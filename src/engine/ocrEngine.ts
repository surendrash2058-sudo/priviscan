import { createWorker, Worker } from 'tesseract.js';
import { OcrWordBox } from './textRiskDetector.ts';

export interface OcrResult {
  success: boolean;
  text: string;
  words: OcrWordBox[];
  error?: string;
}

let sharedWorkerPromise: Promise<Worker> | null = null;

async function getSharedWorker(): Promise<Worker> {
  if (!sharedWorkerPromise) {
    sharedWorkerPromise = createWorker('eng', 1, {
      logger: () => {
        // Never log OCR text or worker telemetry containing user content
      },
    }).catch((err) => {
      sharedWorkerPromise = null;
      throw err;
    });
  }
  return sharedWorkerPromise;
}

export async function runOcrOnImageSource(
  source: HTMLImageElement | HTMLCanvasElement | Blob | string,
  width: number,
  height: number,
  timeoutMs = 25000
): Promise<OcrResult> {
  try {
    const workerPromise = getSharedWorker();
    const timeoutPromise = new Promise<never>((_, reject) =>
      setTimeout(() => reject(new Error('OCR timed out while loading or recognizing text.')), timeoutMs)
    );

    const worker = await Promise.race([workerPromise, timeoutPromise]);

    const recognizePromise = worker.recognize(source, {}, { blocks: true });
    const result = await Promise.race([recognizePromise, timeoutPromise]);

    const words: OcrWordBox[] = [];
    const safeW = Math.max(1, width);
    const safeH = Math.max(1, height);

    const blocks = result.data.blocks ?? [];
    for (const block of blocks) {
      for (const para of block.paragraphs ?? []) {
        for (const line of para.lines ?? []) {
          for (const word of line.words ?? []) {
            if (!word.text || !word.bbox) continue;
            words.push({
              text: word.text,
              box: {
                x: Math.max(0, Math.min(1, word.bbox.x0 / safeW)),
                y: Math.max(0, Math.min(1, word.bbox.y0 / safeH)),
                width: Math.max(0.01, Math.min(1, (word.bbox.x1 - word.bbox.x0) / safeW)),
                height: Math.max(0.01, Math.min(1, (word.bbox.y1 - word.bbox.y0) / safeH)),
              },
            });
          }
        }
      }
    }

    return {
      success: true,
      text: result.data.text ?? '',
      words,
    };
  } catch (err) {
    return {
      success: false,
      text: '',
      words: [],
      error: err instanceof Error ? err.message : 'OCR engine failed to process this image.',
    };
  }
}
