import { useState } from 'react';
import { Trash2 } from 'lucide-react';
import { HistoryEntry, PrivacySettings, RiskLevel } from '../domain/types.ts';

interface HistoryViewProps {
  history: HistoryEntry[];
  settings: PrivacySettings;
  onDeleteEntry: (id: string) => void;
  onClearAll: () => void;
  onStartNewScan: () => void;
}

export function HistoryView({
  history,
  settings,
  onDeleteEntry,
  onClearAll,
  onStartNewScan,
}: HistoryViewProps) {
  const [filter, setFilter] = useState<'All' | RiskLevel | 'None'>('All');

  const filtered = history.filter((h) => filter === 'All' || h.highestRisk === filter);

  return (
    <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-8">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <p className="text-xs font-medium text-cyan-700">Local Audit Log</p>
          <h1 className="text-2xl sm:text-3xl font-bold text-[#0B162C] mt-1">Scan History</h1>
          <p className="text-sm text-slate-600 mt-1">
            Stores only non-sensitive scan summaries locally. Original files, passwords, OTPs, and
            card numbers are never persisted.
          </p>
        </div>

        {history.length > 0 && (
          <button
            type="button"
            onClick={onClearAll}
            className="self-start sm:self-auto min-h-[42px] px-4 py-2 text-sm font-semibold text-red-700 bg-red-50 border border-red-200 hover:bg-red-100 rounded-xl inline-flex items-center gap-2 whitespace-nowrap"
          >
            <Trash2 className="w-4 h-4" />
            <span>Delete All History</span>
          </button>
        )}
      </div>

      {!settings.saveHistory && (
        <div className="bg-slate-100 border border-slate-200 rounded-xl p-4 text-sm text-slate-700">
          Scan history recording is currently disabled in Settings. No new summaries are being
          saved.
        </div>
      )}

      {/* Segmented Risk Filter */}
      <div className="flex flex-wrap items-center gap-1.5 p-1 bg-slate-100 rounded-xl w-fit">
        {(['All', 'High', 'Medium', 'Low', 'None'] as const).map((lvl) => (
          <button
            key={lvl}
            type="button"
            onClick={() => setFilter(lvl)}
            className={`min-h-[36px] px-3.5 py-1.5 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap ${
              filter === lvl
                ? 'bg-white text-[#0B162C] shadow-sm'
                : 'text-slate-600 hover:text-[#0B162C]'
            }`}
          >
            {lvl === 'None' ? 'No Patterns' : lvl}
          </button>
        ))}
      </div>

      {filtered.length === 0 ? (
        <div className="bg-white border border-slate-200 rounded-2xl p-10 text-center space-y-4">
          <p className="text-base font-semibold text-[#0B162C]">
            {history.length === 0
              ? 'No scan summaries recorded'
              : 'No entries match the selected risk filter'}
          </p>
          <p className="text-sm text-slate-600 max-w-md mx-auto">
            Run a privacy scan to inspect photos, PDFs, or text before sharing.
          </p>
          <button
            type="button"
            onClick={onStartNewScan}
            className="min-h-[44px] px-5 py-2.5 bg-[#0B162C] text-white text-sm font-semibold rounded-xl"
          >
            Start Privacy Scan
          </button>
        </div>
      ) : (
        <div className="bg-white border border-slate-200 rounded-2xl divide-y divide-slate-100 overflow-hidden">
          {filtered.map((entry) => (
            <div
              key={entry.id}
              className="p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4 hover:bg-slate-50/70 transition-colors"
            >
              <div className="space-y-1.5 min-w-0">
                <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500 tabular-nums">
                  <span>{new Date(entry.createdAt).toLocaleString()}</span>
                  <span aria-hidden="true">·</span>
                  <span>{entry.itemKinds.join(', ').toUpperCase()}</span>
                  <span aria-hidden="true">·</span>
                  <span
                    className={`font-semibold ${
                      entry.highestRisk === 'High'
                        ? 'text-red-700'
                        : entry.highestRisk === 'Medium'
                          ? 'text-amber-700'
                          : 'text-emerald-700'
                    }`}
                  >
                    {entry.highestRisk === 'None' ? 'No Patterns Found' : `${entry.highestRisk} Risk`}
                  </span>
                </div>

                <h2 className="text-sm font-semibold text-[#0B162C] truncate">
                  {entry.itemNames.join(', ')}
                </h2>

                <p className="text-xs text-slate-600">
                  {entry.findingsCount} finding(s)
                  {entry.categoryLabels.length > 0
                    ? ` (${entry.categoryLabels.join(', ')})`
                    : ''}
                  {' · '}
                  {entry.protectionApplied ? 'Protected copy generated' : 'Unprotected'}
                  {entry.sharedConfirmed ? ' · Share approved' : ''}
                </p>
              </div>

              <button
                type="button"
                aria-label="Delete history entry"
                onClick={() => onDeleteEntry(entry.id)}
                className="self-start sm:self-center min-w-[40px] min-h-[40px] flex items-center justify-center rounded-xl text-slate-400 hover:text-red-600 hover:bg-red-50 transition-colors shrink-0"
              >
                <Trash2 className="w-4 h-4" />
              </button>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
