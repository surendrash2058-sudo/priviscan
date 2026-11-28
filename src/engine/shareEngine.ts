import { ProtectedItemOutput } from '../domain/types.ts';

export interface ShareResult {
  method: 'native_sharesheet' | 'download' | 'clipboard';
  success: boolean;
  message: string;
}

export function isNativeFileShareSupported(): boolean {
  return typeof navigator !== 'undefined' && typeof navigator.share === 'function';
}

export async function shareProtectedOutputs(
  outputs: ProtectedItemOutput[]
): Promise<ShareResult> {
  if (outputs.length === 0) {
    return {
      method: 'native_sharesheet',
      success: false,
      message: 'No protected output available to share.',
    };
  }

  const files = outputs.map(
    (out) => new File([out.blob], out.fileName, { type: out.mimeType })
  );

  if (
    typeof navigator !== 'undefined' &&
    typeof navigator.share === 'function' &&
    typeof navigator.canShare === 'function' &&
    navigator.canShare({ files })
  ) {
    try {
      await navigator.share({
        title: 'Protected via PriviScan',
        text: 'Shared after PriviScan privacy review.',
        files,
      });
      return {
        method: 'native_sharesheet',
        success: true,
        message: 'Approved protected copy handed off to your device share sheet.',
      };
    } catch (err) {
      if (err instanceof Error && err.name === 'AbortError') {
        return {
          method: 'native_sharesheet',
          success: false,
          message: 'Sharing cancelled in system share sheet.',
        };
      }
      // Fall through to download fallback if native share fails due to browser policy
    }
  }

  // Fallback for desktop browsers without file-level navigator.share: download protected copy
  for (const out of outputs) {
    const a = document.createElement('a');
    a.href = out.previewUrl;
    a.download = out.fileName;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
  }

  return {
    method: 'download',
    success: true,
    message:
      'Browser share sheet for files is unavailable here; downloaded the protected copy instead so you can attach it safely.',
  };
}

export async function copyProtectedTextToClipboard(text: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    return false;
  }
}

export function revokeTemporaryUrls(urls: string[]): void {
  for (const url of urls) {
    if (url.startsWith('blob:')) {
      try {
        URL.revokeObjectURL(url);
      } catch {
        // Ignore
      }
    }
  }
}
