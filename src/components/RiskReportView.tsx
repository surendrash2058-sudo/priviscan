import { useState } from 'react';
import {
  AlertCircle,
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  EyeOff,
  Info,
  MapPin,
  ShieldAlert,
} from 'lucide-react';
import { RiskFinding, RiskLevel, ScanReport } from '../domain/types.ts';

interface RiskReportViewProps {
  report: ScanReport;
  onDismissFinding: (itemId: string, findingId: string) => void;
  onProceedToProtect: () => void;
  onBackToSelect: () => void;
}

function RiskBadge({ level }: { level: RiskLevel }) {
  const styles =
    level === 'High'
      ? 'text-red-800 bg-red-50 border-red-200'
      : level === 'Medium'
        ? 'text-amber-800 bg-amber-50 border-amber-200'
        : 'text-slate-700 bg-slate-100 border-slate-200';

  return (
    <span
      className={`inline-flex items-center gap-1 px-2.5 py-0.5 text-xs font-semibold border rounded-md whitespace-nowrap ${styles}`}
    >
      {level === 'High' ? (
        <ShieldAlert className="w-3.5 h-3.5" />
      ) : level === 'Medium' ? (
        <AlertTriangle className="w-3.5 h-3.5" />
      ) : (
        <Info className="w-3.5 h-3.5" />
      )}
      <span>{level} Risk</span>
    </span>
  );
}

export function RiskReportView({
  report,
  onDismissFinding,
  onProceedToProtect,
  onBackToSelect,
}: RiskReportViewProps) {
  const [selectedItemIdx, setSelectedItemIdx] = useState(0);
  const currentItem = report.items[selectedItemIdx] ?? report.items[0];
  const activeFindings = currentItem
    ? currentItem.findings.filter((f) => !f.dismissed)
    : [];
  const dismissedFindings = currentItem
    ? currentItem.findings.filter((f) => f.dismissed)
    : [];

  const statusBanner = (() => {
    switch (report.overallStatus) {
      case 'potential_risk_detected':
        return {
          title: 'Potential Privacy Risk Detected',
          desc: report.summaryText,
          bg: 'bg-red-50 border-red-200 text-red-950',
          icon: <ShieldAlert className="w-6 h-6 text-red-600 shrink-0" />,
        };
      case 'scan_failed':
        return {
          title: 'Scan Failed',
          desc: 'One or more files could not be scanned. Do not treat un-scanned content as safe.',
          bg: 'bg-red-50 border-red-200 text-red-950',
          icon: <AlertCircle className="w-6 h-6 text-red-600 shrink-0" />,
        };
      case 'content_not_fully_scanned':
        return {
          title: 'Content Not Fully Scanned',
          desc: 'Some pages, OCR regions, or classifiers could not finish. Review incomplete warnings carefully.',
          bg: 'bg-amber-50 border-amber-200 text-amber-950',
          icon: <AlertTriangle className="w-6 h-6 text-amber-600 shrink-0" />,
        };
      default:
        return {
          title: 'No Matching Patterns Found',
          desc: 'No configured sensitive patterns or metadata risks matched. Automated scanning has limitations and cannot guarantee content is completely safe.',
          bg: 'bg-emerald-50 border-emerald-200 text-emerald-950',
          icon: <CheckCircle2 className="w-6 h-6 text-emerald-700 shrink-0" />,
        };
    }
  })();

  const totalActiveFindings = report.items.reduce(
    (sum, it) => sum + it.findings.filter((f) => !f.dismissed).length,
    0
  );

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-8">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <p className="text-xs font-medium text-cyan-700">Step 03 · Detect & Explain Risks</p>
          <h1 className="text-2xl sm:text-3xl font-bold text-[#0B162C] mt-1">
            Privacy Risk Report
          </h1>
        </div>
        <div className="flex flex-wrap items-center gap-3">
          <button
            type="button"
            onClick={onBackToSelect}
            className="min-h-[42px] px-4 py-2 text-sm font-medium text-slate-700 bg-white border border-slate-300 hover:bg-slate-50 rounded-xl transition-colors"
          >
            Select Different Content
          </button>
          <button
            type="button"
            onClick={onProceedToProtect}
            className="min-h-[44px] px-5 py-2.5 bg-[#0B162C] hover:bg-[#132445] text-white text-sm font-semibold rounded-xl inline-flex items-center gap-2 transition-colors whitespace-nowrap"
          >
            <span>Protect & Redact Content</span>
            <ArrowRight className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* Outcome Banner */}
      <div className={`border rounded-2xl p-5 flex items-start gap-4 ${statusBanner.bg}`}>
        {statusBanner.icon}
        <div className="space-y-1">
          <h2 className="text-base font-bold">{statusBanner.title}</h2>
          <p className="text-sm leading-relaxed opacity-90">{statusBanner.desc}</p>
        </div>
      </div>

      {/* Summary Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <p className="text-xs text-slate-500">Items Inspected</p>
          <p className="text-2xl font-bold text-[#0B162C] tabular-nums mt-1">
            {report.items.length}
          </p>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <p className="text-xs text-slate-500">Active Findings</p>
          <p className="text-2xl font-bold text-[#0B162C] tabular-nums mt-1">
            {totalActiveFindings}
          </p>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <p className="text-xs text-slate-500">Highest Severity</p>
          <p className="text-2xl font-bold text-[#0B162C] mt-1">{report.highestRisk}</p>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <p className="text-xs text-slate-500">Incomplete / Failed</p>
          <p className="text-2xl font-bold text-[#0B162C] tabular-nums mt-1">
            {report.incompleteItemsCount + report.failedItemsCount}
          </p>
        </div>
      </div>

      {/* Multi-item selector */}
      {report.items.length > 1 && (
        <div className="flex items-center gap-2 overflow-x-auto pb-1">
          {report.items.map((it, idx) => {
            const count = it.findings.filter((f) => !f.dismissed).length;
            return (
              <button
                key={it.item.id}
                type="button"
                onClick={() => setSelectedItemIdx(idx)}
                className={`min-h-[40px] px-4 py-2 rounded-xl text-sm font-medium border whitespace-nowrap shrink-0 transition-colors ${
                  idx === selectedItemIdx
                    ? 'bg-[#0B162C] text-white border-[#0B162C]'
                    : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
                }`}
              >
                {it.item.name} ({count})
              </button>
            );
          })}
        </div>
      )}

      {currentItem && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
          {/* Left: Preview & Technical Diagnostics */}
          <div className="lg:col-span-5 space-y-6">
            <div className="bg-white border border-slate-200 rounded-2xl p-5 space-y-4">
              <div className="flex items-center justify-between gap-2">
                <h3 className="text-sm font-semibold text-[#0B162C] truncate">
                  {currentItem.item.name}
                </h3>
                <span className="text-xs text-slate-500 shrink-0">
                  {currentItem.item.kind.toUpperCase()}
                </span>
              </div>

              {currentItem.item.kind === 'image' && currentItem.item.previewUrl && (
                <div className="relative rounded-xl overflow-hidden border border-slate-200 bg-slate-100">
                  <img
                    src={currentItem.item.previewUrl}
                    alt={currentItem.item.name}
                    className="w-full h-auto block"
                  />
                  {/* Localized OCR / Region Bounding Boxes */}
                  {activeFindings
                    .filter((f) => f.box)
                    .map((f) => (
                      <div
                        key={f.id}
                        title={`${f.categoryLabel}: ${f.maskedExcerpt}`}
                        className="absolute border-2 border-red-500 bg-red-500/20 pointer-events-none"
                        style={{
                          left: `${f.box!.x * 100}%`,
                          top: `${f.box!.y * 100}%`,
                          width: `${f.box!.width * 100}%`,
                          height: `${f.box!.height * 100}%`,
                        }}
                      />
                    ))}
                </div>
              )}

              {currentItem.item.kind === 'pdf' && currentItem.pdfPages && (
                <div className="space-y-3">
                  <p className="text-xs font-semibold text-slate-600">
                    PDF Page Scan Status ({currentItem.pdfPages.length} pages)
                  </p>
                  <div className="space-y-2 max-h-72 overflow-y-auto pr-1">
                    {currentItem.pdfPages.map((pg) => (
                      <div
                        key={pg.pageNumber}
                        className="flex items-center justify-between gap-3 p-2.5 rounded-lg border border-slate-200 text-xs"
                      >
                        <span className="font-medium text-[#0B162C] tabular-nums">
                          Page {pg.pageNumber}
                        </span>
                        <span
                          className={
                            pg.method === 'failed' || pg.method === 'skipped_limit'
                              ? 'text-amber-700 font-semibold'
                              : 'text-slate-600'
                          }
                        >
                          {pg.method === 'text_layer'
                            ? `Text Layer (${pg.extractedTextLength} chars)`
                            : pg.method === 'ocr'
                              ? `Scanned via OCR (${pg.extractedTextLength} chars)`
                              : pg.statusNote ?? 'Not scanned'}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {currentItem.item.kind === 'text' && (
                <pre className="p-4 rounded-xl bg-slate-50 border border-slate-200 text-xs font-mono text-slate-800 whitespace-pre-wrap max-h-64 overflow-y-auto">
                  {currentItem.extractedText}
                </pre>
              )}

              {/* Failure / Incomplete Reasons */}
              {currentItem.failureReason && (
                <div className="p-3.5 rounded-xl bg-red-50 border border-red-200 text-xs text-red-900">
                  <p className="font-semibold">Scan Error</p>
                  <p className="mt-1">{currentItem.failureReason}</p>
                </div>
              )}

              {currentItem.incompleteReasons.length > 0 && (
                <div className="p-3.5 rounded-xl bg-amber-50 border border-amber-200 text-xs text-amber-900 space-y-1">
                  <p className="font-semibold">Incomplete Scan Notice</p>
                  <ul className="list-disc pl-4 space-y-1">
                    {currentItem.incompleteReasons.map((r, i) => (
                      <li key={i}>{r}</li>
                    ))}
                  </ul>
                </div>
              )}

              {/* EXIF / Visual Diagnostics */}
              {currentItem.exif && (
                <div className="border-t border-slate-100 pt-3 space-y-1.5 text-xs text-slate-600">
                  <p className="font-semibold text-[#0B162C] flex items-center gap-1.5">
                    <MapPin className="w-3.5 h-3.5 text-cyan-700" />
                    <span>Metadata Inspection</span>
                  </p>
                  {currentItem.exif.hasGps ? (
                    <p className="text-red-700 font-medium tabular-nums">
                      GPS coordinates present: {currentItem.exif.latitude?.toFixed(4)}°,{' '}
                      {currentItem.exif.longitude?.toFixed(4)}°
                    </p>
                  ) : (
                    <p>
                      {currentItem.exif.hasExif
                        ? 'EXIF header present; no GPS coordinates found.'
                        : 'No EXIF or GPS location header detected.'}
                    </p>
                  )}
                </div>
              )}

              {currentItem.visual && (
                <div className="border-t border-slate-100 pt-3 space-y-1.5 text-xs text-slate-600">
                  <p className="font-semibold text-[#0B162C]">Visual Content Analysis</p>
                  <p>
                    {currentItem.visual.category} · Skin chrominance coverage:{' '}
                    <span className="font-mono tabular-nums">
                      {Math.round(currentItem.visual.skinCoverageRatio * 100)}%
                    </span>
                  </p>
                  <p className="text-slate-500">
                    Whole-image classifier: does not claim exact anatomical region localization.
                  </p>
                </div>
              )}
            </div>
          </div>

          {/* Right: Findings Breakdown */}
          <div className="lg:col-span-7 space-y-4">
            <h2 className="text-lg font-bold text-[#0B162C]">
              Detected Findings ({activeFindings.length})
            </h2>

            {activeFindings.length === 0 ? (
              <div className="bg-white border border-slate-200 rounded-2xl p-8 text-center space-y-2">
                <p className="text-base font-semibold text-[#0B162C]">
                  No active privacy findings for this item
                </p>
                <p className="text-sm text-slate-600 max-w-md mx-auto">
                  You can still open the Protection Editor to manually blur areas, strip EXIF
                  metadata, or review before sharing.
                </p>
              </div>
            ) : (
              <div className="space-y-4">
                {activeFindings.map((finding: RiskFinding) => (
                  <div
                    key={finding.id}
                    className="bg-white border border-slate-200 rounded-2xl p-5 space-y-3"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-3">
                      <div className="space-y-0.5">
                        <h3 className="text-base font-semibold text-[#0B162C]">
                          {finding.categoryLabel}
                        </h3>
                        <p className="text-xs text-slate-500">{finding.locationLabel}</p>
                      </div>
                      <RiskBadge level={finding.riskLevel} />
                    </div>

                    <div className="px-3 py-2 rounded-lg bg-slate-50 border border-slate-200 font-mono text-xs text-slate-700">
                      Detected pattern: {finding.maskedExcerpt}
                    </div>

                    <p className="text-sm text-slate-700 leading-relaxed">{finding.explanation}</p>

                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-2 border-t border-slate-100">
                      <p className="text-xs font-medium text-cyan-800">
                        Suggested action: {finding.suggestedAction}
                      </p>
                      <button
                        type="button"
                        onClick={() => onDismissFinding(currentItem.item.id, finding.id)}
                        className="self-start sm:self-auto min-h-[36px] px-3 py-1.5 text-xs font-medium text-slate-600 hover:text-[#0B162C] bg-slate-100 hover:bg-slate-200 rounded-lg inline-flex items-center gap-1.5 transition-colors whitespace-nowrap"
                      >
                        <EyeOff className="w-3.5 h-3.5" />
                        <span>Dismiss as Benign</span>
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}

            {dismissedFindings.length > 0 && (
              <div className="bg-slate-100 border border-slate-200 rounded-xl p-4 text-xs text-slate-600 flex items-center justify-between gap-3">
                <span>
                  {dismissedFindings.length} finding(s) dismissed by you as benign / false positive.
                </span>
                <button
                  type="button"
                  onClick={() =>
                    dismissedFindings.forEach((f) =>
                      onDismissFinding(currentItem.item.id, f.id)
                    )
                  }
                  className="font-semibold text-cyan-700 hover:underline whitespace-nowrap"
                >
                  Restore All
                </button>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
