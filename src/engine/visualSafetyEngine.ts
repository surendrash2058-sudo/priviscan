import {
  NormalizedBox,
  PrivacySettings,
  RiskFinding,
  RiskLevel,
  VisualClassificationResult,
} from '../domain/types.ts';

export interface PixelBufferInput {
  width: number;
  height: number;
  data: Uint8ClampedArray;
}

/**
 * Pure pixel-buffer visual safety analyzer (100% local, zero external upload).
 * Evaluates YCbCr/HSV skin-chrominance concentration, spatial clustering,
 * edge smoothness, and outdoor sky/water context suppression.
 */
export function analyzePixelBufferForVisualRisk(
  input: PixelBufferInput,
  sensitivity: PrivacySettings['visualSensitivityThreshold'] = 'balanced'
): VisualClassificationResult {
  const { width, height, data } = input;
  const totalPixels = width * height;
  if (totalPixels === 0) {
    return {
      analyzed: false,
      flagged: false,
      riskLevel: 'Low',
      confidence: 0,
      category: 'Unavailable',
      reason: 'Image dimensions are zero.',
      suggestedAction: 'Review image manually before sharing.',
      isWholeImageClassification: true,
      skinCoverageRatio: 0,
      outdoorContextSuppressed: false,
      error: 'Empty image buffer',
    };
  }

  const gridCols = 16;
  const gridRows = 16;
  const cellSkinCounts = new Uint32Array(gridCols * gridRows);
  const cellPixelCounts = new Uint32Array(gridCols * gridRows);

  let skinPixels = 0;
  let centerSkinPixels = 0;
  let centerTotalPixels = 0;
  let skyWaterPixels = 0;
  let documentWhitePixels = 0;
  let luminanceDiffSum = 0;
  let luminanceSamples = 0;

  for (let y = 0; y < height; y++) {
    const inCenterY = y >= height * 0.2 && y <= height * 0.8;
    const rowGrid = Math.min(gridRows - 1, Math.floor((y / height) * gridRows));

    for (let x = 0; x < width; x++) {
      const idx = (y * width + x) * 4;
      const r = data[idx];
      const g = data[idx + 1];
      const b = data[idx + 2];

      const inCenterX = x >= width * 0.2 && x <= width * 0.8;
      const inCenter = inCenterX && inCenterY;
      if (inCenter) centerTotalPixels++;

      const colGrid = Math.min(gridCols - 1, Math.floor((x / width) * gridCols));
      const cellIdx = rowGrid * gridCols + colGrid;
      cellPixelCounts[cellIdx]++;

      // Luminance (BT.601)
      const lum = 0.299 * r + 0.587 * g + 0.114 * b;
      if (x > 0) {
        const prevIdx = idx - 4;
        const prevLum = 0.299 * data[prevIdx] + 0.587 * data[prevIdx + 1] + 0.114 * data[prevIdx + 2];
        luminanceDiffSum += Math.abs(lum - prevLum);
        luminanceSamples++;
      }

      // White/paper background detection (documents/screenshots/receipts)
      if (r > 215 && g > 215 && b > 215 && Math.max(r, g, b) - Math.min(r, g, b) < 22) {
        documentWhitePixels++;
      }

      // Outdoor sky / ocean blue-cyan detection
      if (b > r + 24 && b > g + 6 && lum > 70) {
        skyWaterPixels++;
      }

      // YCbCr skin-tone subspace + RGB dominance rules
      const cb = 128 - 0.168736 * r - 0.331264 * g + 0.5 * b;
      const cr = 128 + 0.5 * r - 0.418688 * g - 0.081312 * b;
      const rgbMax = Math.max(r, g, b);
      const rgbMin = Math.min(r, g, b);

      const isSkin =
        r > 95 &&
        g > 40 &&
        b > 20 &&
        rgbMax - rgbMin > 18 &&
        r - g >= 20 &&
        r > g &&
        r > b &&
        lum > 75 &&
        cb >= 77 &&
        cb <= 128 &&
        cr >= 138 &&
        cr <= 176;

      if (isSkin) {
        skinPixels++;
        cellSkinCounts[cellIdx]++;
        if (inCenter) centerSkinPixels++;
      }
    }
  }

  const skinRatio = skinPixels / totalPixels;
  const centerSkinRatio = centerTotalPixels > 0 ? centerSkinPixels / centerTotalPixels : 0;
  const skyWaterRatio = skyWaterPixels / totalPixels;
  const docWhiteRatio = documentWhitePixels / totalPixels;
  const avgEdgeGradient = luminanceSamples > 0 ? luminanceDiffSum / luminanceSamples : 0;

  // Detect contiguous active grid cells (>38% skin inside cell)
  let hotCells = 0;
  let minCellX = gridCols;
  let minCellY = gridRows;
  let maxCellX = -1;
  let maxCellY = -1;

  for (let row = 0; row < gridRows; row++) {
    for (let col = 0; col < gridCols; col++) {
      const ci = row * gridCols + col;
      const cellTotal = cellPixelCounts[ci];
      if (cellTotal > 0 && cellSkinCounts[ci] / cellTotal >= 0.38) {
        hotCells++;
        minCellX = Math.min(minCellX, col);
        minCellY = Math.min(minCellY, row);
        maxCellX = Math.max(maxCellX, col);
        maxCellY = Math.max(maxCellY, row);
      }
    }
  }

  const hotCellRatio = hotCells / (gridCols * gridRows);

  //Suppress wooden desks / paper documents / bright sky-ocean outdoor beach scenes
  const isLikelyDocumentOrWood = docWhiteRatio > 0.32 || (avgEdgeGradient > 14 && skinRatio < 0.48);
  const outdoorContextSuppressed = skyWaterRatio > 0.16 && skinRatio < 0.42;

  // Threshold calibration by user setting
  const baseTrigger =
    sensitivity === 'strict' ? 0.16 : sensitivity === 'conservative' ? 0.30 : 0.22;

  let rawScore =
    skinRatio * 0.55 +
    centerSkinRatio * 0.3 +
    hotCellRatio * 0.25 -
    (outdoorContextSuppressed ? 0.16 : 0) -
    (isLikelyDocumentOrWood ? 0.18 : 0);

  rawScore = Math.max(0, Math.min(0.96, rawScore));

  // Do not falsely flag ordinary documents, portraits, or low-skin images
  if (rawScore < baseTrigger || skinRatio < 0.11 || hotCells < 8) {
    return {
      analyzed: true,
      flagged: false,
      riskLevel: 'Low',
      confidence: Number((1 - rawScore).toFixed(2)),
      category: outdoorContextSuppressed
        ? 'Outdoor / Beach Context (Not Flagged)'
        : 'No Sensitive Visual Pattern Detected',
      reason: outdoorContextSuppressed
        ? 'Skin-tone regions appear alongside significant open sky/water framing, consistent with outdoor recreation.'
        : 'Visual chrominance and spatial density fall below the sensitivity threshold.',
      suggestedAction: 'No visual blur required unless you want to mask faces or backgrounds manually.',
      isWholeImageClassification: true,
      skinCoverageRatio: Number(skinRatio.toFixed(3)),
      outdoorContextSuppressed,
    };
  }

  let riskLevel: RiskLevel = 'Medium';
  if (rawScore >= 0.46 && centerSkinRatio >= 0.42 && !outdoorContextSuppressed) {
    riskLevel = 'High';
  } else if (outdoorContextSuppressed || rawScore < baseTrigger + 0.08) {
    riskLevel = 'Low';
  }

  const localizedRegion: NormalizedBox | undefined =
    maxCellX >= minCellX && maxCellY >= minCellY && hotCells <= 140
      ? {
          x: Math.max(0, minCellX / gridCols),
          y: Math.max(0, minCellY / gridRows),
          width: Math.min(1, (maxCellX - minCellX + 1) / gridCols),
          height: Math.min(1, (maxCellY - minCellY + 1) / gridRows),
        }
      : undefined;

  const confidence = Number(Math.min(0.92, Math.max(0.38, rawScore + 0.22)).toFixed(2));

  return {
    analyzed: true,
    flagged: true,
    riskLevel,
    confidence,
    category:
      riskLevel === 'High'
        ? 'Potentially Intimate or Exposed Body Imagery'
        : outdoorContextSuppressed
          ? 'Outdoor Swimwear / Exposed Skin Context'
          : 'Potentially Sensitive Personal Photograph',
    reason:
      riskLevel === 'High'
        ? `High concentration of contiguous skin-tone regions (${Math.round(skinRatio * 100)}% frame coverage, ${Math.round(centerSkinRatio * 100)}% central density). Heuristic CV cannot distinguish artistic, medical, or intimate context with certainty.`
        : `Moderate exposed skin-tone concentration (${Math.round(skinRatio * 100)}% frame coverage). Could represent swimwear, fitness, portrait, or private imagery.`,
    suggestedAction:
      'Review image visually. Apply Whole-Image Blur/Pixelate or draw manual blur regions if private.',
    isWholeImageClassification: true,
    localizedRegion,
    skinCoverageRatio: Number(skinRatio.toFixed(3)),
    outdoorContextSuppressed,
  };
}

export async function analyzeImageVisualSafety(
  imgElement: HTMLImageElement,
  itemId: string,
  sensitivity: PrivacySettings['visualSensitivityThreshold']
): Promise<{ result: VisualClassificationResult; finding?: RiskFinding }> {
  try {
    const sampleSize = 192;
    const aspect = imgElement.naturalWidth / Math.max(1, imgElement.naturalHeight);
    const w = aspect >= 1 ? sampleSize : Math.max(32, Math.round(sampleSize * aspect));
    const h = aspect >= 1 ? Math.max(32, Math.round(sampleSize / aspect)) : sampleSize;

    const canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    if (!ctx) {
      throw new Error('Canvas 2D context unavailable for visual classification.');
    }

    ctx.drawImage(imgElement, 0, 0, w, h);
    const imageData = ctx.getImageData(0, 0, w, h);
    const result = analyzePixelBufferForVisualRisk(
      { width: w, height: h, data: imageData.data },
      sensitivity
    );

    if (!result.flagged) {
      return { result };
    }

    const finding: RiskFinding = {
      id: `${itemId}_visual_safety`,
      itemId,
      category: 'explicit_visual',
      categoryLabel: 'Sensitive Visual Content',
      riskLevel: result.riskLevel,
      maskedExcerpt: `${result.category} (heuristic indicator ${Math.round(result.confidence * 100)}%)`,
      locationLabel: 'Whole-Image Visual Analysis (non-localized classifier)',
      explanation: `${result.reason} Note: On-device heuristic confidence is not a guaranteed probability; review and dismiss if this is a benign photo (e.g., beach, sports, family, or artwork).`,
      suggestedAction: result.suggestedAction,
      confidenceNote: `Calibrated indicator: ${Math.round(result.confidence * 100)}% (heuristic, not guaranteed probability)`,
    };

    return { result, finding };
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Visual classifier failed';
    return {
      result: {
        analyzed: false,
        flagged: false,
        riskLevel: 'Low',
        confidence: 0,
        category: 'Classifier Error',
        reason: message,
        suggestedAction: 'Inspect image manually before sharing.',
        isWholeImageClassification: true,
        skinCoverageRatio: 0,
        outdoorContextSuppressed: false,
        error: message,
      },
    };
  }
}
