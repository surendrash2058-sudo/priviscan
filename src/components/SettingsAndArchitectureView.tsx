import { useState } from 'react';
import { CheckCircle2, Play, Plus, ShieldAlert, X } from 'lucide-react';
import { PrivacySettings, RetentionPolicy } from '../domain/types.ts';
import { SelfTestCaseResult, runEngineSelfTests } from '../engine/privacyTests.ts';

interface SettingsAndArchitectureViewProps {
  settings: PrivacySettings;
  onUpdateSettings: (next: PrivacySettings) => void;
  onClearHistory: () => void;
}

export function SettingsAndArchitectureView({
  settings,
  onUpdateSettings,
  onClearHistory,
}: SettingsAndArchitectureViewProps) {
  const [newTerm, setNewTerm] = useState('');
  const [testResults, setTestResults] = useState<SelfTestCaseResult[] | null>(null);

  const handleAddTerm = () => {
    const clean = newTerm.trim();
    if (clean.length < 3) return;
    if (!settings.customSensitiveTerms.includes(clean)) {
      onUpdateSettings({
        ...settings,
        customSensitiveTerms: [...settings.customSensitiveTerms, clean],
      });
    }
    setNewTerm('');
  };

  const handleRunTests = () => {
    setTestResults(runEngineSelfTests());
  };

  return (
    <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-8">
      <div>
        <p className="text-xs font-medium text-cyan-700">Configuration & Transparency</p>
        <h1 className="text-2xl sm:text-3xl font-bold text-[#0B162C] mt-1">
          Privacy Settings & Detection Architecture
        </h1>
      </div>

      {/* Privacy & Retention Controls */}
      <section className="bg-white border border-slate-200 rounded-2xl p-6 space-y-5">
        <h2 className="text-lg font-bold text-[#0B162C]">Local Processing & History Controls</h2>

        <label className="flex items-start justify-between gap-4 cursor-pointer">
          <div>
            <p className="text-sm font-semibold text-[#0B162C]">Save Local Scan Summaries</p>
            <p className="text-xs text-slate-600 mt-0.5">
              Stores only filename, timestamp, risk level, and protection status in localStorage.
              Raw secrets and images are never saved.
            </p>
          </div>
          <input
            type="checkbox"
            checked={settings.saveHistory}
            onChange={(e) => onUpdateSettings({ ...settings, saveHistory: e.target.checked })}
            className="mt-1 w-4 h-4 accent-cyan-600"
          />
        </label>

        <div className="border-t border-slate-100 pt-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <p className="text-sm font-semibold text-[#0B162C]">Automatic History Retention</p>
            <p className="text-xs text-slate-600 mt-0.5">
              Automatically purge local summaries after the selected duration.
            </p>
          </div>
          <select
            value={settings.retentionPolicy}
            onChange={(e) =>
              onUpdateSettings({
                ...settings,
                retentionPolicy: e.target.value as RetentionPolicy,
              })
            }
            className="min-h-[40px] px-3 py-2 text-sm border border-slate-300 rounded-xl bg-white text-[#0B162C]"
          >
            <option value="immediate">Do not retain (immediate clear)</option>
            <option value="24h">24 hours</option>
            <option value="7d">7 days</option>
            <option value="manual">Keep until manually deleted</option>
          </select>
        </div>

        <div className="border-t border-slate-100 pt-4 flex items-center justify-between gap-4">
          <div>
            <p className="text-sm font-semibold text-[#0B162C]">Wipe Stored Summaries</p>
            <p className="text-xs text-slate-600 mt-0.5">
              Remove all locally recorded scan summaries immediately.
            </p>
          </div>
          <button
            type="button"
            onClick={onClearHistory}
            className="min-h-[40px] px-4 py-2 text-xs font-semibold text-red-700 bg-red-50 border border-red-200 hover:bg-red-100 rounded-xl"
          >
            Delete All History
          </button>
        </div>
      </section>

      {/* Scan Engine Preferences */}
      <section className="bg-white border border-slate-200 rounded-2xl p-6 space-y-5">
        <h2 className="text-lg font-bold text-[#0B162C]">Scanning & Protection Preferences</h2>

        <label className="flex items-start justify-between gap-4 cursor-pointer">
          <div>
            <p className="text-sm font-semibold text-[#0B162C]">On-Device OCR (Tesseract)</p>
            <p className="text-xs text-slate-600 mt-0.5">
              Extract text from photos, screenshots, and scanned PDFs locally in WebAssembly.
            </p>
          </div>
          <input
            type="checkbox"
            checked={settings.enableOcr}
            onChange={(e) => onUpdateSettings({ ...settings, enableOcr: e.target.checked })}
            className="mt-1 w-4 h-4 accent-cyan-600"
          />
        </label>

        <label className="flex items-start justify-between gap-4 border-t border-slate-100 pt-4 cursor-pointer">
          <div>
            <p className="text-sm font-semibold text-[#0B162C]">
              On-Device Sensitive Visual Content Classifier
            </p>
            <p className="text-xs text-slate-600 mt-0.5">
              Inspects chrominance and spatial exposure patterns locally to flag potentially
              intimate photos that contain no text.
            </p>
          </div>
          <input
            type="checkbox"
            checked={settings.enableVisualClassifier}
            onChange={(e) =>
              onUpdateSettings({ ...settings, enableVisualClassifier: e.target.checked })
            }
            className="mt-1 w-4 h-4 accent-cyan-600"
          />
        </label>

        <div className="border-t border-slate-100 pt-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <p className="text-sm font-semibold text-[#0B162C]">
              Visual Classifier Sensitivity Calibration
            </p>
            <p className="text-xs text-slate-600 mt-0.5">
              Balanced suppresses outdoor sky/water beach scenes; Strict flags more borderline
              frames.
            </p>
          </div>
          <select
            value={settings.visualSensitivityThreshold}
            onChange={(e) =>
              onUpdateSettings({
                ...settings,
                visualSensitivityThreshold: e.target.value as PrivacySettings['visualSensitivityThreshold'],
              })
            }
            className="min-h-[40px] px-3 py-2 text-sm border border-slate-300 rounded-xl bg-white text-[#0B162C]"
          >
            <option value="strict">Strict</option>
            <option value="balanced">Balanced (Recommended)</option>
            <option value="conservative">Conservative</option>
          </select>
        </div>

        <label className="flex items-start justify-between gap-4 border-t border-slate-100 pt-4 cursor-pointer">
          <div>
            <p className="text-sm font-semibold text-[#0B162C]">
              Strip EXIF & GPS Metadata by Default
            </p>
            <p className="text-xs text-slate-600 mt-0.5">
              Automatically re-encode protected image copies without GPS coordinates or camera
              headers.
            </p>
          </div>
          <input
            type="checkbox"
            checked={settings.autoStripExifDefault}
            onChange={(e) =>
              onUpdateSettings({ ...settings, autoStripExifDefault: e.target.checked })
            }
            className="mt-1 w-4 h-4 accent-cyan-600"
          />
        </label>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 border-t border-slate-100 pt-4">
          <div className="space-y-1.5">
            <label className="text-xs font-semibold text-[#0B162C]" htmlFor="max-file-mb">
              Max File Size Limit (MB)
            </label>
            <input
              id="max-file-mb"
              type="number"
              min={1}
              max={100}
              value={settings.maxFileSizeMb}
              onChange={(e) =>
                onUpdateSettings({
                  ...settings,
                  maxFileSizeMb: Math.max(1, Math.min(100, Number(e.target.value) || 25)),
                })
              }
              className="w-full min-h-[40px] px-3 py-2 text-sm border border-slate-300 rounded-xl font-mono tabular-nums"
            />
          </div>

          <div className="space-y-1.5">
            <label className="text-xs font-semibold text-[#0B162C]" htmlFor="max-pdf-pages">
              Max PDF Pages Scanned
            </label>
            <input
              id="max-pdf-pages"
              type="number"
              min={1}
              max={50}
              value={settings.maxPdfPages}
              onChange={(e) =>
                onUpdateSettings({
                  ...settings,
                  maxPdfPages: Math.max(1, Math.min(50, Number(e.target.value) || 12)),
                })
              }
              className="w-full min-h-[40px] px-3 py-2 text-sm border border-slate-300 rounded-xl font-mono tabular-nums"
            />
          </div>
        </div>

        {/* Custom Sensitive Keywords */}
        <div className="border-t border-slate-100 pt-4 space-y-3">
          <div>
            <p className="text-sm font-semibold text-[#0B162C]">Custom Sensitive Keywords</p>
            <p className="text-xs text-slate-600 mt-0.5">
              Flag project codenames, internal tags, or personal identifiers during text and OCR
              scans.
            </p>
          </div>

          <div className="flex items-center gap-2">
            <input
              type="text"
              value={newTerm}
              onChange={(e) => setNewTerm(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault();
                  handleAddTerm();
                }
              }}
              placeholder="Add custom term (min 3 chars)..."
              className="flex-1 min-h-[40px] px-3 py-2 text-sm border border-slate-300 rounded-xl"
            />
            <button
              type="button"
              onClick={handleAddTerm}
              className="min-h-[40px] px-4 py-2 bg-[#0B162C] text-white text-xs font-semibold rounded-xl inline-flex items-center gap-1.5"
            >
              <Plus className="w-4 h-4" />
              <span>Add</span>
            </button>
          </div>

          <div className="flex flex-wrap gap-2">
            {settings.customSensitiveTerms.map((term) => (
              <span
                key={term}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-slate-100 border border-slate-200 rounded-lg text-xs font-mono text-[#0B162C]"
              >
                <span>{term}</span>
                <button
                  type="button"
                  aria-label={`Remove ${term}`}
                  onClick={() =>
                    onUpdateSettings({
                      ...settings,
                      customSensitiveTerms: settings.customSensitiveTerms.filter(
                        (t) => t !== term
                      ),
                    })
                  }
                  className="text-slate-500 hover:text-red-600"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </span>
            ))}
          </div>
        </div>
      </section>

      {/* Live Engine Verification Suite */}
      <section className="bg-white border border-slate-200 rounded-2xl p-6 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h2 className="text-lg font-bold text-[#0B162C]">
              Live Engine & Calibration Test Suite
            </h2>
            <p className="text-xs text-slate-600 mt-0.5">
              Execute automated assertions covering Luhn card checks, PII detection, text redaction,
              and beach/document visual calibration.
            </p>
          </div>
          <button
            type="button"
            onClick={handleRunTests}
            className="self-start sm:self-auto min-h-[40px] px-4 py-2 bg-[#0B162C] hover:bg-[#132445] text-white text-xs font-semibold rounded-xl inline-flex items-center gap-2 whitespace-nowrap"
          >
            <Play className="w-3.5 h-3.5" />
            <span>Run Verification Tests</span>
          </button>
        </div>

        {testResults && (
          <div className="divide-y divide-slate-100 border border-slate-200 rounded-xl overflow-hidden">
            {testResults.map((tc) => (
              <div key={tc.id} className="p-3.5 flex items-start justify-between gap-3 text-xs">
                <div>
                  <p className="font-semibold text-[#0B162C]">{tc.name}</p>
                  <p className="text-slate-600 mt-0.5">{tc.detail}</p>
                </div>
                <span
                  className={`inline-flex items-center gap-1 font-semibold shrink-0 ${
                    tc.passed ? 'text-emerald-700' : 'text-red-700'
                  }`}
                >
                  {tc.passed ? (
                    <CheckCircle2 className="w-4 h-4" />
                  ) : (
                    <ShieldAlert className="w-4 h-4" />
                  )}
                  <span>{tc.passed ? 'PASS' : 'FAIL'}</span>
                </span>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Privacy Limitations & Disclaimer */}
      <section className="bg-white border border-slate-200 rounded-2xl p-6 space-y-3 text-sm text-slate-600">
        <h2 className="text-lg font-bold text-[#0B162C]">
          Privacy Limitations & Detection Disclaimer
        </h2>
        <ul className="list-disc pl-5 space-y-1.5 text-xs leading-relaxed">
          <li>
            <strong>No guaranteed safety:</strong> Automated regex, Luhn checksums, OCR, and
            heuristic visual classifiers reduce accidental leaks but cannot detect every context-dependent
            secret. A "No Matching Patterns Found" result does not mean content is completely safe.
          </li>
          <li>
            <strong>Visual Classifier Scope:</strong> On-device pixel chrominance analysis evaluates
            skin-tone density and framing heuristics across the whole image; it cannot distinguish
            artistic, medical, sports, or intimate intent with certainty and does not claim exact
            anatomical localization. Always review and override false positives manually.
          </li>
          <li>
            <strong>PDF Redaction Transparency:</strong> PriviScan generates protected PDFs by
            rasterizing redacted pages into non-extractable page images via pdf-lib. Pages skipped
            due to page limits or rendering errors are excluded from the protected output and
            explicitly flagged.
          </li>
          <li>
            <strong>Platform Pre-Share Checkpoint:</strong> Neither web browsers nor Android allow an
            app to silently intercept every share gesture inside third-party apps. PriviScan acts as
            your deliberate pre-sharing checkpoint before handing approved copies to the system
            share sheet.
          </li>
        </ul>
      </section>
    </div>
  );
}
