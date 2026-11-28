import { Loader2, ShieldAlert } from 'lucide-react';
import { ContentInputItem } from '../domain/types.ts';
import { ScanProgressUpdate } from '../engine/scanCoordinator.ts';

interface ScanProgressViewProps {
  items: ContentInputItem[];
  progress: ScanProgressUpdate;
  errorMessage: string | null;
  onCancel: () => void;
  onBackToSelect: () => void;
}

export function ScanProgressView({
  items,
  progress,
  errorMessage,
  onCancel,
  onBackToSelect,
}: ScanProgressViewProps) {
  return (
    <div className="max-w-3xl mx-auto px-4 sm:px-6 py-12">
      <div className="bg-white border border-slate-200 rounded-2xl p-6 sm:p-10 space-y-8">
        <div className="space-y-2">
          <p className="text-xs font-medium text-cyan-700">Step 02 · Scanning Content Locally</p>
          <h1 className="text-2xl font-bold text-[#0B162C]">
            {errorMessage ? 'Scan Interrupted' : 'Analyzing Content for Privacy Risks'}
          </h1>
          <p className="text-sm text-slate-600">
            Inspecting text patterns, metadata, PDF pages, OCR output, and visual signals on your
            device.
          </p>
        </div>

        {errorMessage ? (
          <div className="bg-red-50 border border-red-200 rounded-xl p-5 space-y-4">
            <div className="flex items-start gap-3">
              <ShieldAlert className="w-5 h-5 text-red-600 shrink-0 mt-0.5" />
              <div className="space-y-1">
                <p className="text-sm font-semibold text-red-900">Scan did not complete</p>
                <p className="text-sm text-red-800">{errorMessage}</p>
              </div>
            </div>
            <button
              type="button"
              onClick={onBackToSelect}
              className="min-h-[42px] px-4 py-2 bg-[#0B162C] text-white text-sm font-semibold rounded-xl"
            >
              Return to Content Selection
            </button>
          </div>
        ) : (
          <>
            <div className="space-y-3">
              <div className="flex items-center justify-between text-sm">
                <span className="font-semibold text-[#0B162C] flex items-center gap-2">
                  <Loader2 className="w-4 h-4 text-cyan-600 animate-spin" />
                  <span>{progress.stage}</span>
                </span>
                <span className="font-mono text-xs text-slate-600 tabular-nums">
                  {progress.percent}%
                </span>
              </div>

              <div className="w-full h-2.5 bg-slate-100 rounded-full overflow-hidden">
                <div
                  className="h-full bg-cyan-600 transition-all duration-200"
                  style={{ width: `${Math.max(4, progress.percent)}%` }}
                />
              </div>

              <div className="flex items-center justify-between text-xs text-slate-500">
                <span className="truncate">{progress.detail}</span>
                <span className="tabular-nums shrink-0">
                  Item {progress.currentItemIndex} of {progress.totalItems}
                </span>
              </div>
            </div>

            <div className="border-t border-slate-100 pt-5 space-y-3">
              <p className="text-xs font-semibold text-slate-500">Queued Items</p>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {items.map((item, idx) => (
                  <div
                    key={item.id}
                    className="flex items-center gap-3 p-2.5 rounded-xl border border-slate-200 bg-slate-50"
                  >
                    {item.kind === 'image' && item.previewUrl ? (
                      <img
                        src={item.previewUrl}
                        alt={item.name}
                        className="w-10 h-10 rounded-lg object-cover shrink-0"
                      />
                    ) : (
                      <div className="w-10 h-10 rounded-lg bg-[#0B162C] text-cyan-400 flex items-center justify-center text-xs font-mono shrink-0">
                        {item.kind.toUpperCase()}
                      </div>
                    )}
                    <div className="min-w-0">
                      <p className="text-xs font-medium text-[#0B162C] truncate">{item.name}</p>
                      <p className="text-[11px] text-slate-500 tabular-nums">
                        {idx + 1 < progress.currentItemIndex
                          ? 'Scanned'
                          : idx + 1 === progress.currentItemIndex
                            ? 'Inspecting...'
                            : 'Waiting'}
                      </p>
                    </div>
                  </div>
                ))}
              </div>
            </div>

            <div className="flex justify-end">
              <button
                type="button"
                onClick={onCancel}
                className="min-h-[42px] px-4 py-2 text-sm font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-xl transition-colors"
              >
                Cancel Scan
              </button>
            </div>
          </>
        )}
      </div>
    </div>
  );
}
