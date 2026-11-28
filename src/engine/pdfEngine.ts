import * as pdfjsLib from 'pdfjs-dist';
import pdfWorkerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url';
import { PdfPageScanStatus, RiskFinding } from '../domain/types.ts';
import { runOcrOnImageSource } from './ocrEngine.ts';
import { scanTextForRisks } from './textRiskDetector.ts';

pdfjsLib.GlobalWorkerOptions.workerSrc = pdfWorkerUrl;

export interface PdfScanOutcome {
  success: boolean;
  isPasswordProtected: boolean;
  totalPages: number;
  pages: PdfPageScanStatus[];
  pageCanvases: Map<number, HTMLCanvasElement>;
  extractedText: string;
  findings: RiskFinding[];
  incompleteReasons: string[];
  failureReason?: string;
}

export async function scanPdfDocument(
  file: File,
  itemId: string,
  options: {
    maxPages: number;
    enableOcr: boolean;
    customTerms: string[];
    onPageProgress?: (page: number, total: number, note: string) => void;
  }
): Promise<PdfScanOutcome> {
  const pageCanvases = new Map<number, HTMLCanvasElement>();
  const pages: PdfPageScanStatus[] = [];
  const allFindings: RiskFinding[] = [];
  const incompleteReasons: string[] = [];
  const extractedChunks: string[] = [];

  try {
    const buffer = await file.arrayBuffer();
    const loadingTask = pdfjsLib.getDocument({ data: new Uint8Array(buffer) });
    const pdf = await loadingTask.promise;

    const totalPages = pdf.numPages;
    const limit = Math.min(totalPages, options.maxPages);

    if (totalPages > options.maxPages) {
      incompleteReasons.push(
        `PDF has ${totalPages} pages; scanning stopped at the configured limit of ${options.maxPages} pages.`
      );
    }

    for (let pageNum = 1; pageNum <= totalPages; pageNum++) {
      if (pageNum > limit) {
        pages.push({
          pageNumber: pageNum,
          method: 'skipped_limit',
          statusNote: `Skipped (exceeds ${options.maxPages}-page scan limit in Settings).`,
          renderedWidth: 0,
          renderedHeight: 0,
          extractedTextLength: 0,
        });
        continue;
      }

      options.onPageProgress?.(pageNum, limit, `Rendering and inspecting page ${pageNum} of ${limit}`);

      try {
        const page = await pdf.getPage(pageNum);
        const viewport = page.getViewport({ scale: 1.75 });

        const canvas = document.createElement('canvas');
        canvas.width = Math.round(viewport.width);
        canvas.height = Math.round(viewport.height);
        const ctx = canvas.getContext('2d');

        if (!ctx) {
          throw new Error('Could not initialize canvas context for PDF page rendering.');
        }

        await page.render({ canvasContext: ctx, viewport, canvas }).promise;
        pageCanvases.set(pageNum, canvas);
        const previewDataUrl = canvas.toDataURL('image/png');

        // Extract native text layer
        const textContent = await page.getTextContent();
        const textItems = textContent.items as Array<{
          str?: string;
          transform?: number[];
          width?: number;
          height?: number;
        }>;
        const pageText = textItems
          .map((item) => item.str ?? '')
          .join(' ')
          .replace(/\s+/g, ' ')
          .trim();

        if (pageText.length >= 25) {
          // Build approximate word boxes from PDF text items
          const wordBoxes = textItems
            .filter((it) => it.str && it.str.trim().length > 0 && Array.isArray(it.transform))
            .map((it) => {
              const tx = it.transform!;
              const x = tx[4] * 1.75;
              const yBottom = canvas.height - tx[5] * 1.75;
              const h = Math.max(12, (it.height || 12) * 1.75);
              const w = Math.max(12, (it.width || 24) * 1.75);
              return {
                text: it.str!.trim(),
                box: {
                  x: Math.max(0, Math.min(1, x / canvas.width)),
                  y: Math.max(0, Math.min(1, (yBottom - h) / canvas.height)),
                  width: Math.max(0.01, Math.min(1, w / canvas.width)),
                  height: Math.max(0.01, Math.min(1, (h * 1.25) / canvas.height)),
                },
              };
            });

          extractedChunks.push(`[Page ${pageNum}]\n${pageText}`);
          const pageFindings = scanTextForRisks(pageText, {
            itemId,
            pageNumber: pageNum,
            customTerms: options.customTerms,
            ocrWords: wordBoxes,
          });
          allFindings.push(...pageFindings);

          pages.push({
            pageNumber: pageNum,
            method: 'text_layer',
            renderedWidth: canvas.width,
            renderedHeight: canvas.height,
            previewDataUrl,
            extractedTextLength: pageText.length,
          });
        } else if (options.enableOcr) {
          options.onPageProgress?.(pageNum, limit, `Running OCR on scanned PDF page ${pageNum}`);
          const ocr = await runOcrOnImageSource(canvas, canvas.width, canvas.height);

          if (!ocr.success) {
            incompleteReasons.push(
              `Page ${pageNum} has no selectable text and OCR failed (${ocr.error ?? 'unknown error'}).`
            );
            pages.push({
              pageNumber: pageNum,
              method: 'failed',
              statusNote: ocr.error ?? 'OCR failed on scanned page.',
              renderedWidth: canvas.width,
              renderedHeight: canvas.height,
              previewDataUrl,
              extractedTextLength: 0,
            });
          } else {
            const ocrText = ocr.text.trim();
            extractedChunks.push(`[Page ${pageNum} OCR]\n${ocrText}`);
            const pageFindings = scanTextForRisks(ocrText, {
              itemId,
              pageNumber: pageNum,
              customTerms: options.customTerms,
              ocrWords: ocr.words,
            });
            allFindings.push(...pageFindings);

            pages.push({
              pageNumber: pageNum,
              method: 'ocr',
              statusNote:
                ocrText.length === 0
                  ? 'Scanned page via OCR; no readable text detected.'
                  : undefined,
              renderedWidth: canvas.width,
              renderedHeight: canvas.height,
              previewDataUrl,
              extractedTextLength: ocrText.length,
            });
          }
        } else {
          incompleteReasons.push(
            `Page ${pageNum} appears to be a scanned image and OCR is disabled in Settings.`
          );
          pages.push({
            pageNumber: pageNum,
            method: 'failed',
            statusNote: 'No selectable text; OCR disabled.',
            renderedWidth: canvas.width,
            renderedHeight: canvas.height,
            previewDataUrl,
            extractedTextLength: 0,
          });
        }
      } catch (pageErr) {
        const msg = pageErr instanceof Error ? pageErr.message : 'Unable to render PDF page.';
        incompleteReasons.push(`Page ${pageNum} could not be scanned: ${msg}`);
        pages.push({
          pageNumber: pageNum,
          method: 'failed',
          statusNote: msg,
          renderedWidth: 0,
          renderedHeight: 0,
          extractedTextLength: 0,
        });
      }
    }

    return {
      success: true,
      isPasswordProtected: false,
      totalPages,
      pages,
      pageCanvases,
      extractedText: extractedChunks.join('\n\n'),
      findings: allFindings,
      incompleteReasons,
    };
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Failed to parse PDF document.';
    const isEncrypted =
      typeof err === 'object' &&
      err !== null &&
      'name' in err &&
      (err as { name?: string }).name === 'PasswordException';

    return {
      success: false,
      isPasswordProtected: isEncrypted,
      totalPages: 0,
      pages: [],
      pageCanvases,
      extractedText: '',
      findings: [],
      incompleteReasons: [],
      failureReason: isEncrypted
        ? 'This PDF is password-protected or encrypted and cannot be scanned without unlocking it first.'
        : `Corrupted or unreadable PDF: ${message}`,
    };
  }
}
