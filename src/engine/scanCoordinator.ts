import {
  ContentInputItem,
  PrivacySettings,
  RiskFinding,
  RiskLevel,
  ScanOutcomeStatus,
  ScanReport,
  ScannedItemResult,
  riskWeight,
} from '../domain/types.ts';
import { inspectImageExif, validateFileHeader } from './exifEngine.ts';
import { runOcrOnImageSource } from './ocrEngine.ts';
import { scanPdfDocument } from './pdfEngine.ts';
import { scanTextForRisks } from './textRiskDetector.ts';
import { analyzeImageVisualSafety } from './visualSafetyEngine.ts';

export interface ScanProgressUpdate {
  stage: string;
  detail: string;
  currentItemIndex: number;
  totalItems: number;
  percent: number;
}

export interface ScanExecutionBundle {
  report: ScanReport;
  imageElements: Map<string, HTMLImageElement>;
  pdfCanvases: Map<string, Map<number, HTMLCanvasElement>>;
}

export async function loadImageElement(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('Failed to decode image pixels.'));
    img.src = src;
  });
}

export async function executePrivacyScan(
  items: ContentInputItem[],
  settings: PrivacySettings,
  onProgress?: (update: ScanProgressUpdate) => void,
  signal?: AbortSignal
): Promise<ScanExecutionBundle> {
  const imageElements = new Map<string, HTMLImageElement>();
  const pdfCanvases = new Map<string, Map<number, HTMLCanvasElement>>();
  const scannedItems: ScannedItemResult[] = [];

  for (let i = 0; i < items.length; i++) {
    if (signal?.aborted) {
      throw new Error('Scan cancelled by user.');
    }

    const item = items[i];
    const basePct = Math.round((i / Math.max(1, items.length)) * 100);
    const stepSpan = Math.round(100 / Math.max(1, items.length));

    onProgress?.({
      stage: 'Validating file & resource limits',
      detail: `Checking ${item.name}`,
      currentItemIndex: i + 1,
      totalItems: items.length,
      percent: Math.min(95, basePct + Math.round(stepSpan * 0.1)),
    });

    // Check size limit
    const maxBytes = settings.maxFileSizeMb * 1024 * 1024;
    if (item.sizeBytes > maxBytes) {
      scannedItems.push({
        item,
        status: 'scan_failed',
        findings: [],
        ocrAttempted: false,
        ocrSucceeded: false,
        extractedText: '',
        incompleteReasons: [],
        failureReason: `File exceeds the configured ${settings.maxFileSizeMb} MB resource limit.`,
      });
      continue;
    }

    if (item.file) {
      const headerCheck = await validateFileHeader(item.file);
      if (!headerCheck.valid) {
        scannedItems.push({
          item,
          status: 'scan_failed',
          findings: [],
          ocrAttempted: false,
          ocrSucceeded: false,
          extractedText: '',
          incompleteReasons: [],
          failureReason: headerCheck.reason ?? 'Unsupported or corrupted file.',
        });
        continue;
      }
    }

    if (item.kind === 'text') {
      onProgress?.({
        stage: 'Scanning text patterns & checksums',
        detail: `Analyzing ${item.name}`,
        currentItemIndex: i + 1,
        totalItems: items.length,
        percent: Math.min(95, basePct + Math.round(stepSpan * 0.7)),
      });

      const content = item.textContent ?? '';
      const findings = scanTextForRisks(content, {
        itemId: item.id,
        customTerms: settings.customSensitiveTerms,
      });

      scannedItems.push({
        item,
        status: findings.length > 0 ? 'potential_risk_detected' : 'no_patterns_found',
        findings,
        ocrAttempted: false,
        ocrSucceeded: false,
        extractedText: content,
        incompleteReasons: [],
      });
      continue;
    }

    if (item.kind === 'image') {
      const findings: RiskFinding[] = [];
      const incompleteReasons: string[] = [];

      onProgress?.({
        stage: 'Inspecting EXIF & GPS metadata',
        detail: `Reading headers for ${item.name}`,
        currentItemIndex: i + 1,
        totalItems: items.length,
        percent: Math.min(95, basePct + Math.round(stepSpan * 0.25)),
      });

      const blobSource = item.file ?? (item.previewUrl ? await fetch(item.previewUrl).then((r) => r.blob()) : null);
      let exifReport;
      if (blobSource) {
        const exifRes = await inspectImageExif(blobSource, item.id);
        exifReport = exifRes.report;
        findings.push(...exifRes.findings);
      }

      let imgEl: HTMLImageElement;
      try {
        const url = item.previewUrl || (item.file ? URL.createObjectURL(item.file) : '');
        imgEl = await loadImageElement(url);
        imageElements.set(item.id, imgEl);
      } catch (err) {
        scannedItems.push({
          item,
          status: 'scan_failed',
          findings,
          exif: exifReport,
          ocrAttempted: false,
          ocrSucceeded: false,
          extractedText: '',
          incompleteReasons,
          failureReason:
            err instanceof Error ? err.message : 'Unable to decode image for scanning.',
        });
        continue;
      }

      // Visual Content Classification
      let visualResult;
      if (settings.enableVisualClassifier) {
        onProgress?.({
          stage: 'Analyzing visual content on-device',
          detail: `Checking visual sensitivity for ${item.name}`,
          currentItemIndex: i + 1,
          totalItems: items.length,
          percent: Math.min(95, basePct + Math.round(stepSpan * 0.45)),
        });

        const visualRes = await analyzeImageVisualSafety(
          imgEl,
          item.id,
          settings.visualSensitivityThreshold
        );
        visualResult = visualRes.result;
        if (visualRes.finding) {
          findings.push(visualRes.finding);
        }
        if (!visualResult.analyzed) {
          incompleteReasons.push(
            `Visual classifier did not complete: ${visualResult.error ?? 'Unknown error'}`
          );
        }
      } else {
        incompleteReasons.push('Visual content classifier is disabled in Settings.');
      }

      // OCR Text Extraction
      let ocrAttempted = false;
      let ocrSucceeded = false;
      let ocrError: string | undefined;
      let extractedText = '';

      if (settings.enableOcr) {
        ocrAttempted = true;
        onProgress?.({
          stage: 'Running on-device OCR text recognition',
          detail: `Extracting readable text from ${item.name}`,
          currentItemIndex: i + 1,
          totalItems: items.length,
          percent: Math.min(95, basePct + Math.round(stepSpan * 0.75)),
        });

        const ocr = await runOcrOnImageSource(imgEl, imgEl.naturalWidth, imgEl.naturalHeight);
        ocrSucceeded = ocr.success;
        ocrError = ocr.error;
        extractedText = ocr.text;

        if (!ocr.success) {
          incompleteReasons.push(
            `OCR failed for ${item.name}: ${ocr.error ?? 'Text inside image could not be scanned.'}`
          );
        } else if (ocr.text.trim().length > 0) {
          const textFindings = scanTextForRisks(ocr.text, {
            itemId: item.id,
            locationPrefix: 'OCR Text',
            customTerms: settings.customSensitiveTerms,
            ocrWords: ocr.words,
          });
          findings.push(...textFindings);
        }
      } else {
        incompleteReasons.push('OCR text recognition is disabled in Settings.');
      }

      const status: ScanOutcomeStatus =
        findings.length > 0
          ? 'potential_risk_detected'
          : incompleteReasons.length > 0
            ? 'content_not_fully_scanned'
            : 'no_patterns_found';

      scannedItems.push({
        item,
        status,
        findings,
        exif: exifReport,
        visual: visualResult,
        ocrAttempted,
        ocrSucceeded,
        ocrError,
        extractedText,
        incompleteReasons,
      });
      continue;
    }

    if (item.kind === 'pdf') {
      if (!item.file) {
        scannedItems.push({
          item,
          status: 'scan_failed',
          findings: [],
          ocrAttempted: false,
          ocrSucceeded: false,
          extractedText: '',
          incompleteReasons: [],
          failureReason: 'Missing PDF file payload.',
        });
        continue;
      }

      onProgress?.({
        stage: 'Extracting PDF text & rendering pages',
        detail: `Inspecting ${item.name}`,
        currentItemIndex: i + 1,
        totalItems: items.length,
        percent: Math.min(95, basePct + Math.round(stepSpan * 0.5)),
      });

      const pdfRes = await scanPdfDocument(item.file, item.id, {
        maxPages: settings.maxPdfPages,
        enableOcr: settings.enableOcr,
        customTerms: settings.customSensitiveTerms,
        onPageProgress: (_page, _total, note) => {
          onProgress?.({
            stage: 'Scanning PDF pages',
            detail: `${item.name}: ${note}`,
            currentItemIndex: i + 1,
            totalItems: items.length,
            percent: Math.min(95, basePct + Math.round(stepSpan * 0.75)),
          });
        },
      });

      pdfCanvases.set(item.id, pdfRes.pageCanvases);

      if (!pdfRes.success) {
        scannedItems.push({
          item,
          status: 'scan_failed',
          findings: [],
          ocrAttempted: false,
          ocrSucceeded: false,
          extractedText: '',
          incompleteReasons: [],
          failureReason: pdfRes.failureReason ?? 'PDF scan failed.',
        });
        continue;
      }

      const ocrUsed = pdfRes.pages.some((p) => p.method === 'ocr');
      const ocrOk = !pdfRes.pages.some((p) => p.method === 'failed');

      const status: ScanOutcomeStatus =
        pdfRes.findings.length > 0
          ? 'potential_risk_detected'
          : pdfRes.incompleteReasons.length > 0
            ? 'content_not_fully_scanned'
            : 'no_patterns_found';

      scannedItems.push({
        item,
        status,
        findings: pdfRes.findings,
        ocrAttempted: ocrUsed,
        ocrSucceeded: ocrOk,
        extractedText: pdfRes.extractedText,
        pdfPages: pdfRes.pages,
        incompleteReasons: pdfRes.incompleteReasons,
      });
    }
  }

  onProgress?.({
    stage: 'Compiling privacy risk report',
    detail: 'Finalizing risk levels and protection recommendations',
    currentItemIndex: items.length,
    totalItems: items.length,
    percent: 100,
  });

  const allFindings = scannedItems.flatMap((s) => s.findings.filter((f) => !f.dismissed));
  const failedItemsCount = scannedItems.filter((s) => s.status === 'scan_failed').length;
  const incompleteItemsCount = scannedItems.filter(
    (s) => s.incompleteReasons.length > 0 || s.status === 'content_not_fully_scanned'
  ).length;

  let highestRisk: RiskLevel | 'None' = 'None';
  for (const f of allFindings) {
    if (riskWeight(f.riskLevel) > riskWeight(highestRisk)) {
      highestRisk = f.riskLevel;
    }
  }

  let overallStatus: ScanOutcomeStatus = 'no_patterns_found';
  if (allFindings.length > 0) {
    overallStatus = 'potential_risk_detected';
  } else if (failedItemsCount === scannedItems.length && scannedItems.length > 0) {
    overallStatus = 'scan_failed';
  } else if (incompleteItemsCount > 0 || failedItemsCount > 0) {
    overallStatus = 'content_not_fully_scanned';
  }

  const summaryText =
    overallStatus === 'potential_risk_detected'
      ? `Detected ${allFindings.length} potential privacy finding(s) across ${scannedItems.length} item(s). Review and protect before sharing.`
      : overallStatus === 'scan_failed'
        ? 'Scanning failed for the selected content. Do not share without manual inspection.'
        : overallStatus === 'content_not_fully_scanned'
          ? 'Some portions of the content could not be scanned. Review warnings carefully before sharing.'
          : 'No matching sensitive patterns were found. Automated checks cannot guarantee complete safety — review manually before sharing.';

  return {
    report: {
      id: `scan_${Date.now()}`,
      createdAt: Date.now(),
      overallStatus,
      highestRisk,
      items: scannedItems,
      totalFindings: allFindings.length,
      incompleteItemsCount,
      failedItemsCount,
      summaryText,
    },
    imageElements,
    pdfCanvases,
  };
}
