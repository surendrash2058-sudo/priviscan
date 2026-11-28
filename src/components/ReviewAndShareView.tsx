import { useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Copy,
  Download,
  RefreshCw,
  Share2,
  ShieldCheck,
} from 'lucide-react';
import { ProtectedItemOutput, ScanReport, formatBytes } from '../domain/types.ts';
import {
  ShareResult,
  copyProtectedTextToClipboard,
  isNativeFileShareSupported,
  shareProtectedOutputs,
} from '../engine/shareEngine.ts';

interface ReviewAndShareViewProps {
  report: ScanReport;
  protectedOutputs: ProtectedItemOutput[];
  rescanReport: ScanReport | null;
  isRescanning: boolean;
  onRescanProtected: () => Promise<void>;
  onReturnToEditor: () => void;
  onCancelSharing: () => void;
  onApprovedShareComplete: (method: string) => void;
}

export function ReviewAndShareView({
  report,
  protectedOutputs,
  rescanReport,
  isRescanning,
  onRescanProtected,
  onReturnToEditor,
  onCancelSharing,
  onApprovedShareComplete,
}: ReviewAndShareViewProps) {
  const [selectedIdx, setSelectedIdx] = useState(0);
  const [userApproved, setUserApproved] = useState(false);
  const [shareFeedback, setShareFeedback] = useState<ShareResult | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const originalScanned = report.items[selectedIdx] ?? report.items[0];
  const protectedOut =
    protectedOutputs.find((o) => o.itemId === originalScanned?.item.id) ??
    protectedOutputs[selectedIdx];

  const remainingWarnings: string[] = [];
  for (const sc of report.items) {
    if (sc.incompleteReasons.length > 0) {
      remainingWarnings.push(`${sc.item.name}: ${sc.incompleteReasons.join(' ')}`);
    }
    if (sc.failureReason) {
      remainingWarnings.push(`${sc.item.name}: ${sc.failureReason}`);
    }
  }
  if (rescanReport && rescanReport.totalFindings > 0) {
    remainingWarnings.push(
      `Rescan of protected copy still detected ${rescanReport.totalFindings} finding(s). Consider returning to the editor.`
    );
  }

  const handleShare = async () => {
    if (!userApproved) return;
    const res = await shareProtectedOutputs(protectedOutputs);
    setShareFeedback(res);
    if (res.success) {
      onApprovedShareComplete(res.method);
    }
  };

  const handleDownloadSingle = (out: ProtectedItemOutput) => {
    if (!userApproved) return;
    const a = document.createElement('a');
    a.href = out.previewUrl;
    a.download = out.fileName;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    onApprovedShareComplete('download');
    setShareFeedback({
      method: 'download',
      success: true,
      message: `Saved protected copy "${out.fileName}". Your original file was not modified.`,
    });
  };

  const handleCopyText = async (out: ProtectedItemOutput) => {
    if (!userApproved || !out.textOutput) return;
    const ok = await copyProtectedTextToClipboard(out.textOutput);
    if (ok) {
      setCopiedId(out.itemId);
      setTimeout(() => setCopiedId(null), 2000);
      onApprovedShareComplete('clipboard');
    }
  };

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-8">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <p className="text-xs font-medium text-cyan-700">
            Step 05 & 06 · Review & Controlled Sharing
          </p>
          <h1 className="text-2xl sm:text-3xl font-bold text-[#0B162C] mt-1">
            Review Protected Copy Before Sharing
          </h1>
        </div>
        <div className="flex flex-wrap items-center gap-3">
          <button
            type="button"
            onClick={onReturnToEditor}
            className="min-h-[42px] px-4 py-2 text-sm font-medium text-slate-700 bg-white border border-slate-300 hover:bg-slate-50 rounded-xl"
          >
            Return to Editor
          </button>
          <button
            type="button"
            onClick={() => void onRescanProtected()}
            disabled={isRescanning}
            className="min-h-[42px] px-4 py-2 text-sm font-medium text-cyan-800 bg-cyan-50 border border-cyan-200 hover:bg-cyan-100 rounded-xl inline-flex items-center gap-2 disabled:opacity-60"
          >
            <RefreshCw className={`w-4 h-4 ${isRescanning ? 'animate-spin' : ''}`} />
            <span>{isRescanning ? 'Rescanning...' : 'Rescan Protected Version'}</span>
          </button>
        </div>
      </div>

      {/* Rescan Verification Result */}
      {rescanReport && (
        <div
          className={`border rounded-2xl p-4 flex items-start gap-3 text-sm ${
            rescanReport.totalFindings === 0
              ? 'bg-emerald-50 border-emerald-200 text-emerald-950'
              : 'bg-amber-50 border-amber-200 text-amber-950'
          }`}
        >
          {rescanReport.totalFindings === 0 ? (
            <CheckCircle2 className="w-5 h-5 text-emerald-700 shrink-0 mt-0.5" />
          ) : (
            <AlertTriangle className="w-5 h-5 text-amber-700 shrink-0 mt-0.5" />
          )}
          <div>
            <p className="font-semibold">
              {rescanReport.totalFindings === 0
                ? 'Protected copy passed rescan with 0 detectable sensitive patterns or GPS tags.'
                : `Protected copy rescan detected ${rescanReport.totalFindings} remaining pattern(s).`}
            </p>
            <p className="text-xs opacity-90 mt-0.5">{rescanReport.summaryText}</p>
          </div>
        </div>
      )}

      {/* Remaining Warnings */}
      {remainingWarnings.length > 0 && (
        <div className="bg-amber-50 border border-amber-200 rounded-2xl p-5 space-y-2 text-sm text-amber-950">
          <p className="font-semibold flex items-center gap-2">
            <AlertTriangle className="w-4 h-4 text-amber-700" />
            <span>Remaining Warnings to Verify</span>
          </p>
          <ul className="list-disc pl-5 text-xs space-y-1">
            {remainingWarnings.map((w, i) => (
              <li key={i}>{w}</li>
            ))}
          </ul>
        </div>
      )}

      {/* Multi-item switcher */}
      {report.items.length > 1 && (
        <div className="flex items-center gap-2 overflow-x-auto pb-1">
          {report.items.map((it, idx) => (
            <button
              key={it.item.id}
              type="button"
              onClick={() => setSelectedIdx(idx)}
              className={`min-h-[40px] px-4 py-2 rounded-xl text-sm font-medium border whitespace-nowrap shrink-0 ${
                idx === selectedIdx
                  ? 'bg-[#0B162C] text-white border-[#0B162C]'
                  : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
              }`}
            >
              {it.item.name}
            </button>
          ))}
        </div>
      )}

      {/* Original vs Protected Side-by-Side Comparison */}
      {originalScanned && protectedOut && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 items-stretch">
          <div className="bg-white border border-slate-200 rounded-2xl p-5 space-y-3 flex flex-col">
            <div className="flex items-center justify-between text-xs">
              <span className="font-semibold text-slate-700">Original (Preserved Untouched)</span>
              <span className="text-slate-500 tabular-nums">
                {formatBytes(originalScanned.item.sizeBytes)}
              </span>
            </div>
            {originalScanned.item.kind === 'image' && originalScanned.item.previewUrl ? (
              <img
                src={originalScanned.item.previewUrl}
                alt="Original preview"
                className="w-full max-h-[380px] object-contain rounded-xl border border-slate-200 bg-slate-50"
              />
            ) : originalScanned.item.kind === 'pdf' &&
              originalScanned.pdfPages?.[0]?.previewDataUrl ? (
              <img
                src={originalScanned.pdfPages[0].previewDataUrl}
                alt="Original PDF page 1"
                className="w-full max-h-[380px] object-contain rounded-xl border border-slate-200 bg-slate-50"
              />
            ) : (
              <pre className="p-4 rounded-xl bg-slate-50 border border-slate-200 text-xs font-mono text-slate-700 whitespace-pre-wrap flex-1 max-h-[380px] overflow-y-auto">
                {originalScanned.item.textContent}
              </pre>
            )}
          </div>

          <div className="bg-white border border-cyan-300 rounded-2xl p-5 space-y-3 flex flex-col">
            <div className="flex items-center justify-between text-xs">
              <span className="font-semibold text-cyan-800">
                Protected Copy ({protectedOut.fileName})
              </span>
              <span className="text-slate-500 tabular-nums">
                {formatBytes(protectedOut.sizeBytes)}
              </span>
            </div>

            {originalScanned.item.kind === 'image' ? (
              <img
                src={protectedOut.previewUrl}
                alt="Protected preview"
                className="w-full max-h-[380px] object-contain rounded-xl border border-slate-200 bg-slate-50"
              />
            ) : originalScanned.item.kind === 'pdf' ? (
              <iframe
                title="Protected PDF Preview"
                src={protectedOut.previewUrl}
                className="w-full h-[380px] rounded-xl border border-slate-200 bg-slate-50"
              />
            ) : (
              <pre className="p-4 rounded-xl bg-cyan-50/40 border border-cyan-200 text-xs font-mono text-[#0B162C] whitespace-pre-wrap flex-1 max-h-[380px] overflow-y-auto">
                {protectedOut.textOutput}
              </pre>
            )}

            <div className="border-t border-slate-100 pt-3 space-y-1.5 text-xs text-slate-700">
              <p className="font-semibold text-[#0B162C]">Applied Protections</p>
              <ul className="list-disc pl-4 space-y-1">
                {protectedOut.appliedActions.map((act, idx) => (
                  <li key={idx}>{act}</li>
                ))}
              </ul>
              {protectedOut.permanentPdfRedactionNote && (
                <p className="text-cyan-800 pt-1">{protectedOut.permanentPdfRedactionNote}</p>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Mandatory Explicit Approval & Controlled Share Gate */}
      <div className="bg-white border border-slate-200 rounded-2xl p-6 space-y-5">
        <div className="flex items-start gap-3">
          <ShieldCheck className="w-6 h-6 text-cyan-700 shrink-0 mt-0.5" />
          <div className="space-y-1">
            <h2 className="text-base font-bold text-[#0B162C]">
              Explicit Pre-Share Confirmation Required
            </h2>
            <p className="text-sm text-slate-600">
              PriviScan never shares or uploads files automatically. Confirm that you inspected the
              protected copy before opening the share sheet or downloading it.
            </p>
          </div>
        </div>

        <label className="flex items-start gap-3 p-4 rounded-xl bg-slate-50 border border-slate-200 cursor-pointer">
          <input
            type="checkbox"
            checked={userApproved}
            onChange={(e) => setUserApproved(e.target.checked)}
            className="mt-1 w-4 h-4 accent-cyan-600"
          />
          <span className="text-sm font-medium text-[#0B162C]">
            I have compared the original and protected copy, reviewed all warnings, and approve
            sharing only the protected version.
          </span>
        </label>

        {shareFeedback && (
          <div
            className={`p-4 rounded-xl border text-sm ${
              shareFeedback.success
                ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
                : 'bg-amber-50 border-amber-200 text-amber-900'
            }`}
          >
            {shareFeedback.message}
          </div>
        )}

        <div className="flex flex-wrap items-center justify-between gap-4 pt-2">
          <button
            type="button"
            onClick={onCancelSharing}
            className="min-h-[44px] px-4 py-2.5 text-sm font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-xl"
          >
            Cancel & Discard Temp Copies
          </button>

          <div className="flex flex-wrap items-center gap-3">
            {protectedOut?.textOutput !== undefined && (
              <button
                type="button"
                disabled={!userApproved}
                onClick={() => void handleCopyText(protectedOut)}
                className="min-h-[44px] px-4 py-2.5 rounded-xl text-sm font-semibold border border-slate-300 text-[#0B162C] bg-white hover:bg-slate-50 disabled:opacity-40 inline-flex items-center gap-2"
              >
                <Copy className="w-4 h-4" />
                <span>{copiedId ? 'Copied Protected Text' : 'Copy Protected Text'}</span>
              </button>
            )}

            {protectedOut && (
              <button
                type="button"
                disabled={!userApproved}
                onClick={() => handleDownloadSingle(protectedOut)}
                className="min-h-[44px] px-4 py-2.5 rounded-xl text-sm font-semibold border border-slate-300 text-[#0B162C] bg-white hover:bg-slate-50 disabled:opacity-40 inline-flex items-center gap-2"
              >
                <Download className="w-4 h-4" />
                <span>Download Protected Copy</span>
              </button>
            )}

            <button
              type="button"
              disabled={!userApproved}
              onClick={() => void handleShare()}
              className="min-h-[46px] px-5 py-2.5 rounded-xl text-sm font-semibold bg-[#0B162C] hover:bg-[#132445] disabled:bg-slate-200 disabled:text-slate-400 text-white inline-flex items-center gap-2 transition-colors"
            >
              <Share2 className="w-4 h-4" />
              <span>
                {isNativeFileShareSupported()
                  ? 'Continue to Device Sharesheet'
                  : 'Export Approved Protected Copy'}
              </span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
