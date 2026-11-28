import { PDFDocument } from 'pdf-lib';
import {
  ContentInputItem,
  CropRect,
  ItemProtectionState,
  ProtectedItemOutput,
  RedactionMode,
  RedactionRegion,
  RiskFinding,
} from '../domain/types.ts';
import { generateRedactedText } from './textRiskDetector.ts';

function applyRegionEffect(
  ctx: CanvasRenderingContext2D,
  sourceCanvas: HTMLCanvasElement,
  region: { x: number; y: number; width: number; height: number },
  mode: RedactionMode,
  intensity: number
) {
  const rx = Math.max(0, Math.floor(region.x));
  const ry = Math.max(0, Math.floor(region.y));
  const rw = Math.max(1, Math.min(sourceCanvas.width - rx, Math.ceil(region.width)));
  const rh = Math.max(1, Math.min(sourceCanvas.height - ry, Math.ceil(region.height)));

  if (mode === 'solid') {
    ctx.save();
    ctx.fillStyle = '#0B162C';
    ctx.fillRect(rx, ry, rw, rh);
    ctx.restore();
    return;
  }

  if (mode === 'pixelate') {
    const blockSize = Math.max(6, Math.round(intensity * 2.4));
    const smallW = Math.max(1, Math.floor(rw / blockSize));
    const smallH = Math.max(1, Math.floor(rh / blockSize));
    const tmp = document.createElement('canvas');
    tmp.width = smallW;
    tmp.height = smallH;
    const tCtx = tmp.getContext('2d');
    if (!tCtx) return;

    tCtx.imageSmoothingEnabled = false;
    tCtx.drawImage(sourceCanvas, rx, ry, rw, rh, 0, 0, smallW, smallH);

    ctx.save();
    ctx.imageSmoothingEnabled = false;
    ctx.drawImage(tmp, 0, 0, smallW, smallH, rx, ry, rw, rh);
    ctx.restore();
    return;
  }

  // Blur mode (multi-pass scaled blur works reliably across all browsers including Safari/WebView)
  const blurRadius = Math.max(6, Math.round(intensity * 1.8));
  const tmp = document.createElement('canvas');
  tmp.width = rw;
  tmp.height = rh;
  const tCtx = tmp.getContext('2d');
  if (!tCtx) return;

  tCtx.save();
  tCtx.filter = `blur(${blurRadius}px)`;
  // Pad source sampling slightly so blur edges remain opaque inside region
  const pad = Math.min(24, blurRadius);
  const sx = Math.max(0, rx - pad);
  const sy = Math.max(0, ry - pad);
  const sw = Math.min(sourceCanvas.width - sx, rw + pad * 2);
  const sh = Math.min(sourceCanvas.height - sy, rh + pad * 2);
  tCtx.drawImage(sourceCanvas, sx, sy, sw, sh, sx - rx, sy - ry, sw, sh);
  tCtx.restore();

  // Also apply pixel-downscale fallback in case CSS canvas filter isn't supported
  if (!('filter' in tCtx) || tCtx.filter === 'none') {
    const scale = 0.08;
    const sw2 = Math.max(2, Math.floor(rw * scale));
    const sh2 = Math.max(2, Math.floor(rh * scale));
    const mini = document.createElement('canvas');
    mini.width = sw2;
    mini.height = sh2;
    const mCtx = mini.getContext('2d');
    if (mCtx) {
      mCtx.drawImage(sourceCanvas, rx, ry, rw, rh, 0, 0, sw2, sh2);
      tCtx.imageSmoothingEnabled = true;
      tCtx.drawImage(mini, 0, 0, sw2, sh2, 0, 0, rw, rh);
    }
  }

  ctx.drawImage(tmp, 0, 0, rw, rh, rx, ry, rw, rh);
}

export function renderProtectedCanvas(
  baseImageOrCanvas: HTMLImageElement | HTMLCanvasElement,
  state: ItemProtectionState,
  pageNumber?: number
): HTMLCanvasElement {
  const srcW =
    baseImageOrCanvas instanceof HTMLImageElement
      ? baseImageOrCanvas.naturalWidth
      : baseImageOrCanvas.width;
  const srcH =
    baseImageOrCanvas instanceof HTMLImageElement
      ? baseImageOrCanvas.naturalHeight
      : baseImageOrCanvas.height;

  const fullCanvas = document.createElement('canvas');
  fullCanvas.width = Math.max(1, srcW);
  fullCanvas.height = Math.max(1, srcH);
  const fullCtx = fullCanvas.getContext('2d')!;
  fullCtx.drawImage(baseImageOrCanvas, 0, 0, fullCanvas.width, fullCanvas.height);

  // Snapshot original pixels so overlapping redactions don't distort sampling unevenly
  const cleanCopy = document.createElement('canvas');
  cleanCopy.width = fullCanvas.width;
  cleanCopy.height = fullCanvas.height;
  cleanCopy.getContext('2d')!.drawImage(fullCanvas, 0, 0);

  if (state.wholeImageMode) {
    applyRegionEffect(
      fullCtx,
      cleanCopy,
      { x: 0, y: 0, width: fullCanvas.width, height: fullCanvas.height },
      state.wholeImageMode,
      state.wholeImageIntensity
    );
  }

  const pageRegions = state.regions.filter(
    (r) => pageNumber === undefined || r.pageNumber === undefined || r.pageNumber === pageNumber
  );

  for (const reg of pageRegions) {
    applyRegionEffect(
      fullCtx,
      cleanCopy,
      {
        x: reg.box.x * fullCanvas.width,
        y: reg.box.y * fullCanvas.height,
        width: reg.box.width * fullCanvas.width,
        height: reg.box.height * fullCanvas.height,
      },
      reg.mode,
      reg.intensity
    );
  }

  if (state.cropRect && !pageNumber) {
    const c: CropRect = state.cropRect;
    const cx = Math.max(0, Math.floor(c.x * fullCanvas.width));
    const cy = Math.max(0, Math.floor(c.y * fullCanvas.height));
    const cw = Math.max(16, Math.min(fullCanvas.width - cx, Math.floor(c.width * fullCanvas.width)));
    const ch = Math.max(16, Math.min(fullCanvas.height - cy, Math.floor(c.height * fullCanvas.height)));
    const cropped = document.createElement('canvas');
    cropped.width = cw;
    cropped.height = ch;
    cropped.getContext('2d')!.drawImage(fullCanvas, cx, cy, cw, ch, 0, 0, cw, ch);
    return cropped;
  }

  return fullCanvas;
}

export async function generateProtectedCopy(
  item: ContentInputItem,
  findings: RiskFinding[],
  state: ItemProtectionState,
  sourceElement?: HTMLImageElement,
  pdfPageCanvases?: Map<number, HTMLCanvasElement>
): Promise<ProtectedItemOutput> {
  const appliedActions: string[] = [];

  if (item.kind === 'text') {
    const redactedText =
      state.redactedTextOverride !== undefined
        ? state.redactedTextOverride
        : generateRedactedText(item.textContent ?? '', findings);

    if (redactedText !== (item.textContent ?? '')) {
      appliedActions.push('Sensitive text spans replaced with redaction markers');
    } else {
      appliedActions.push('Copied without modifications');
    }

    const blob = new Blob([redactedText], { type: 'text/plain;charset=utf-8' });
    const baseName = item.name.replace(/\.[^.]+$/, '') || 'protected_message';
    return {
      itemId: item.id,
      fileName: `protected_${baseName}.txt`,
      mimeType: 'text/plain',
      blob,
      previewUrl: URL.createObjectURL(blob),
      sizeBytes: blob.size,
      textOutput: redactedText,
      appliedActions,
      metadataStripped: true,
    };
  }

  if (item.kind === 'image') {
    if (!sourceElement) {
      throw new Error('Image source could not be loaded to create protected copy.');
    }

    const outCanvas = renderProtectedCanvas(sourceElement, state);

    if (state.wholeImageMode) {
      appliedActions.push(`Whole-image ${state.wholeImageMode} applied`);
    }
    if (state.regions.length > 0) {
      appliedActions.push(`${state.regions.length} sensitive region(s) redacted`);
    }
    if (state.cropRect) {
      appliedActions.push('Image cropped to selected area');
    }
    // Re-encoding via Canvas always strips EXIF/GPS headers cleanly
    appliedActions.push('EXIF & GPS location metadata stripped (re-encoded copy)');

    const outputMime = item.mimeType === 'image/png' ? 'image/png' : 'image/jpeg';
    const ext = outputMime === 'image/png' ? 'png' : 'jpg';
    const blob = await new Promise<Blob>((resolve, reject) => {
      outCanvas.toBlob(
        (b) => (b ? resolve(b) : reject(new Error('Failed to encode protected image blob.'))),
        outputMime,
        0.92
      );
    });

    const baseName = item.name.replace(/\.[^.]+$/, '') || 'image';
    return {
      itemId: item.id,
      fileName: `protected_${baseName}.${ext}`,
      mimeType: outputMime,
      blob,
      previewUrl: URL.createObjectURL(blob),
      sizeBytes: blob.size,
      appliedActions,
      metadataStripped: true,
    };
  }

  // PDF Protection: rasterizes pages with burned-in redactions into a clean PDF via pdf-lib
  // so underlying text objects cannot be extracted on protected pages.
  if (!pdfPageCanvases || pdfPageCanvases.size === 0) {
    throw new Error('No rendered PDF pages are available to build a protected PDF copy.');
  }

  const outPdf = await PDFDocument.create();
  const pageNumbers = Array.from(pdfPageCanvases.keys()).sort((a, b) => a - b);

  for (const pNum of pageNumbers) {
    const baseCanvas = pdfPageCanvases.get(pNum)!;
    const redactedCanvas = renderProtectedCanvas(baseCanvas, state, pNum);
    const pngBytes = await new Promise<ArrayBuffer>((resolve, reject) => {
      redactedCanvas.toBlob(
        (b) =>
          b
            ? b.arrayBuffer().then(resolve).catch(reject)
            : reject(new Error(`Failed to encode PDF page ${pNum}`)),
        'image/png'
      );
    });
    const embedded = await outPdf.embedPng(pngBytes);
    const page = outPdf.addPage([embedded.width, embedded.height]);
    page.drawImage(embedded, {
      x: 0,
      y: 0,
      width: embedded.width,
      height: embedded.height,
    });
  }

  if (state.regions.length > 0) {
    appliedActions.push(
      `${state.regions.length} PDF region(s) flattened into non-extractable page images`
    );
  } else {
    appliedActions.push('PDF pages re-encoded without selectable text layer');
  }

  const pdfBytes = await outPdf.save();
  const blob = new Blob([new Uint8Array(pdfBytes)], { type: 'application/pdf' });
  const baseName = item.name.replace(/\.pdf$/i, '') || 'document';

  return {
    itemId: item.id,
    fileName: `protected_${baseName}.pdf`,
    mimeType: 'application/pdf',
    blob,
    previewUrl: URL.createObjectURL(blob),
    sizeBytes: blob.size,
    appliedActions,
    metadataStripped: true,
    permanentPdfRedactionNote:
      `Flattened ${pageNumbers.length} scanned page(s) into rasterized PDF pages so redacted text cannot be copied or extracted from the underlying document.`,
  };
}

export function createInitialProtectionState(
  item: ContentInputItem,
  findings: RiskFinding[],
  autoStripExif: boolean
): ItemProtectionState {
  const regions: RedactionRegion[] = [];
  for (const f of findings) {
    if (f.box && !f.dismissed) {
      regions.push({
        id: `auto_${f.id}`,
        itemId: item.id,
        pageNumber: f.pageNumber,
        box: f.box,
        mode: f.riskLevel === 'High' ? 'solid' : 'blur',
        intensity: 14,
        source: 'auto',
        label: f.categoryLabel,
        findingId: f.id,
      });
    }
  }

  const hasVisualFlag = findings.some(
    (f) => f.category === 'explicit_visual' && !f.dismissed && f.riskLevel !== 'Low'
  );

  return {
    itemId: item.id,
    regions,
    wholeImageMode: hasVisualFlag ? 'blur' : null,
    wholeImageIntensity: 16,
    stripMetadata: autoStripExif,
    cropRect: null,
  };
}
