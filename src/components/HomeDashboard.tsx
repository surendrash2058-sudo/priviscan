import { useState } from 'react';
import {
  ArrowRight,
  FileText,
  Image as ImageIcon,
  Lock,
  MessageSquareText,
  ShieldCheck,
} from 'lucide-react';
import { HistoryEntry, PrivacySettings, ScreenId } from '../domain/types.ts';
import { SAMPLE_IMAGES } from '../engine/sampleFactory.ts';

interface HomeDashboardProps {
  settings: PrivacySettings;
  history: HistoryEntry[];
  onStartScan: (presetKind?: 'image' | 'pdf' | 'text') => void;
  onLoadSample: (
    sampleType: 'receipt' | 'travel' | 'beach' | 'gps' | 'pdf' | 'text'
  ) => Promise<void>;
  onNavigate: (screen: ScreenId) => void;
}

export function HomeDashboard({
  settings,
  history,
  onStartScan,
  onLoadSample,
  onNavigate,
}: HomeDashboardProps) {
  const [loadingSample, setLoadingSample] = useState<string | null>(null);
  const [emblemError, setEmblemError] = useState(false);

  const handleSampleClick = async (
    key: 'receipt' | 'travel' | 'beach' | 'gps' | 'pdf' | 'text'
  ) => {
    setLoadingSample(key);
    try {
      await onLoadSample(key);
    } finally {
      setLoadingSample(null);
    }
  };

  const recent = history.slice(0, 4);

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 sm:py-12 space-y-12">
      {/* Hero Split */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-stretch">
        <div className="lg:col-span-7 bg-white border border-slate-200 rounded-2xl p-6 sm:p-10 flex flex-col justify-between gap-8">
          <div className="space-y-4">
            <p className="text-xs font-medium text-cyan-700 tracking-wide">
              On-device pre-sharing privacy checkpoint
            </p>
            <h1 className="text-3xl sm:text-4xl lg:text-[42px] font-bold tracking-tight text-[#0B162C] leading-[1.15] text-balance">
              Think Before You Share. Protect Before Exposure.
            </h1>
            <p className="text-base text-slate-600 leading-relaxed max-w-2xl">
              Check photos, screenshots, PDF documents, and messages locally before sending them on
              WhatsApp, Gmail, or social apps. PriviScan detects exposed credentials, identity
              numbers, GPS coordinates, and sensitive visuals — then creates a separate protected
              copy while leaving your original untouched.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-4 pt-2">
            <button
              type="button"
              onClick={() => onStartScan()}
              className="min-h-[48px] px-6 py-3 bg-[#0B162C] hover:bg-[#132445] text-white text-sm font-semibold rounded-xl inline-flex items-center gap-2.5 transition-colors whitespace-nowrap shrink-0"
            >
              <span>Start Privacy Scan</span>
              <ArrowRight className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={() => onNavigate('settings')}
              className="min-h-[48px] px-5 py-3 bg-slate-100 hover:bg-slate-200 text-[#0B162C] text-sm font-medium rounded-xl transition-colors whitespace-nowrap shrink-0"
            >
              Review Local Privacy Controls
            </button>
          </div>
        </div>

        <div className="lg:col-span-5 bg-[#0B162C] text-white rounded-2xl overflow-hidden border border-slate-800 flex flex-col justify-between">
          <div className="relative h-56 sm:h-64 lg:h-full min-h-[220px] bg-slate-900 overflow-hidden">
            {!emblemError ? (
              <img
                src={SAMPLE_IMAGES.emblem}
                alt="PriviScan privacy shield emblem"
                referrerPolicy="no-referrer"
                onError={() => setEmblemError(true)}
                className="w-full h-full object-cover"
              />
            ) : (
              <div className="w-full h-full flex items-center justify-center bg-gradient-to-br from-[#0B162C] to-slate-800">
                <ShieldCheck className="w-16 h-16 text-cyan-400" />
              </div>
            )}
            <div className="absolute inset-0 bg-gradient-to-t from-[#0B162C] via-[#0B162C]/45 to-transparent" />
            <div className="absolute bottom-0 left-0 right-0 p-6 space-y-2">
              <div className="flex items-center gap-2 text-xs text-cyan-300 font-medium">
                <Lock className="w-3.5 h-3.5" />
                <span>Local browser & device processing only</span>
              </div>
              <p className="text-sm text-slate-200 leading-relaxed">
                Select → Scan → Detect → Protect → Review → Approve → Share. Nothing leaves your
                device unless you explicitly approve the protected copy.
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* Quick Entry Actions */}
      <section aria-labelledby="quick-entry-heading" className="space-y-4">
        <div className="flex items-baseline justify-between gap-4">
          <h2 id="quick-entry-heading" className="text-xl font-bold text-[#0B162C]">
            Select Content to Check
          </h2>
          <span className="text-xs text-slate-500 whitespace-nowrap">
            Max {settings.maxFileSizeMb} MB per file · {settings.maxPdfPages} PDF pages
          </span>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
          <button
            type="button"
            onClick={() => onStartScan('image')}
            className="text-left bg-white border border-slate-200 hover:border-cyan-500 rounded-xl p-6 transition-colors flex flex-col justify-between gap-4 min-h-[144px]"
          >
            <div className="w-10 h-10 rounded-lg bg-cyan-50 text-cyan-700 flex items-center justify-center">
              <ImageIcon className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-base font-semibold text-[#0B162C]">Select Photos & Screenshots</h3>
              <p className="text-sm text-slate-600 mt-1">
                Runs OCR text extraction, sensitive visual classification, and EXIF GPS inspection.
              </p>
            </div>
          </button>

          <button
            type="button"
            onClick={() => onStartScan('pdf')}
            className="text-left bg-white border border-slate-200 hover:border-cyan-500 rounded-xl p-6 transition-colors flex flex-col justify-between gap-4 min-h-[144px]"
          >
            <div className="w-10 h-10 rounded-lg bg-cyan-50 text-cyan-700 flex items-center justify-center">
              <FileText className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-base font-semibold text-[#0B162C]">Select PDF Document</h3>
              <p className="text-sm text-slate-600 mt-1">
                Extracts text layers, runs OCR on scanned pages, and flags unreadable pages clearly.
              </p>
            </div>
          </button>

          <button
            type="button"
            onClick={() => onStartScan('text')}
            className="text-left bg-white border border-slate-200 hover:border-cyan-500 rounded-xl p-6 transition-colors flex flex-col justify-between gap-4 min-h-[144px]"
          >
            <div className="w-10 h-10 rounded-lg bg-cyan-50 text-cyan-700 flex items-center justify-center">
              <MessageSquareText className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-base font-semibold text-[#0B162C]">Scan Text or Message</h3>
              <p className="text-sm text-slate-600 mt-1">
                Paste messages or open text files to catch OTPs, passwords, IBANs, and addresses.
              </p>
            </div>
          </button>
        </div>
      </section>

      {/* Interactive Test Scenarios */}
      <section aria-labelledby="sample-scenarios-heading" className="space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-baseline justify-between gap-2">
          <h2 id="sample-scenarios-heading" className="text-xl font-bold text-[#0B162C]">
            Interactive Verification Scenarios
          </h2>
          <p className="text-sm text-slate-600">
            Load a sample file immediately to test OCR, GPS stripping, PDF flattening, or visual review.
          </p>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {[
            {
              key: 'receipt' as const,
              title: 'Cafe Receipt Photo (OCR)',
              meta: 'Image · Email, Phone, Address',
              desc: 'Tests Tesseract OCR bounding-box localization and automatic region blur.',
            },
            {
              key: 'travel' as const,
              title: 'Boarding Pass Photo (OCR)',
              meta: 'Image · Travel Itinerary PII',
              desc: 'Tests document photo scanning for passenger contact and ticket details.',
            },
            {
              key: 'gps' as const,
              title: 'GPS-Tagged Photo (EXIF)',
              meta: 'JPEG · 37.77° N, 122.42° W',
              desc: 'Tests binary EXIF GPS coordinate extraction and metadata stripping.',
            },
            {
              key: 'beach' as const,
              title: 'Beach Volleyball Photo (CV)',
              meta: 'Image · Visual Classifier Check',
              desc: 'Tests outdoor context suppression and manual false-positive dismissal.',
            },
            {
              key: 'pdf' as const,
              title: 'Clinic Discharge PDF (2 Pages)',
              meta: 'PDF · SSN, IBAN, MRN, OTP',
              desc: 'Tests multi-page PDF parsing and rasterized non-extractable redaction.',
            },
            {
              key: 'text' as const,
              title: 'Forwarded Credentials Text',
              meta: 'Text · Password, Card, OTP',
              desc: 'Tests Luhn card check, password/OTP detection, and marker replacement.',
            },
          ].map((s) => (
            <button
              key={s.key}
              type="button"
              disabled={loadingSample !== null}
              onClick={() => handleSampleClick(s.key)}
              className="text-left bg-white border border-slate-200 hover:border-[#0B162C] rounded-xl p-5 transition-colors flex flex-col justify-between gap-3 disabled:opacity-60"
            >
              <div className="space-y-1.5">
                <p className="text-xs text-slate-500 font-medium">{s.meta}</p>
                <h3 className="text-sm font-semibold text-[#0B162C]">{s.title}</h3>
                <p className="text-xs text-slate-600 leading-relaxed">{s.desc}</p>
              </div>
              <span className="text-xs font-semibold text-cyan-700">
                {loadingSample === s.key ? 'Preparing sample...' : 'Load & Inspect →'}
              </span>
            </button>
          ))}
        </div>
      </section>

      {/* Recent Activity & Privacy Status */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-8 pt-2">
        <div className="lg:col-span-7 bg-white border border-slate-200 rounded-xl p-6 space-y-4">
          <div className="flex items-center justify-between gap-4">
            <h2 className="text-lg font-bold text-[#0B162C]">Recent Scan Activity</h2>
            <button
              type="button"
              onClick={() => onNavigate('history')}
              className="text-xs font-semibold text-cyan-700 hover:text-cyan-800 whitespace-nowrap"
            >
              View All History
            </button>
          </div>

          {recent.length === 0 ? (
            <div className="py-8 text-center space-y-2 border-t border-slate-100">
              <p className="text-sm font-medium text-slate-700">No scan summaries recorded yet</p>
              <p className="text-xs text-slate-500 max-w-md mx-auto">
                When history is enabled, PriviScan stores only non-sensitive metadata (date, item
                count, and risk level). Passwords, card numbers, and photos are never saved.
              </p>
            </div>
          ) : (
            <div className="divide-y divide-slate-100">
              {recent.map((entry) => (
                <div
                  key={entry.id}
                  className="py-3 flex items-center justify-between gap-4 text-sm"
                >
                  <div className="min-w-0">
                    <p className="font-medium text-[#0B162C] truncate">
                      {entry.itemNames.join(', ')}
                    </p>
                    <p className="text-xs text-slate-500 tabular-nums">
                      {new Date(entry.createdAt).toLocaleString()} · {entry.findingsCount} finding(s)
                      {entry.protectionApplied ? ' · Protected copy created' : ''}
                    </p>
                  </div>
                  <span
                    className={`text-xs font-semibold shrink-0 ${
                      entry.highestRisk === 'High'
                        ? 'text-red-700'
                        : entry.highestRisk === 'Medium'
                          ? 'text-amber-700'
                          : 'text-emerald-700'
                    }`}
                  >
                    {entry.highestRisk === 'None' ? 'No Patterns' : `${entry.highestRisk} Risk`}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="lg:col-span-5 bg-white border border-slate-200 rounded-xl p-6 space-y-4">
          <h2 className="text-lg font-bold text-[#0B162C]">Protection Status & Tips</h2>
          <div className="space-y-3 text-sm text-slate-600 divide-y divide-slate-100">
            <div className="pt-1 flex items-center justify-between gap-2">
              <span>OCR Text Scanning</span>
              <span className="font-semibold text-[#0B162C]">
                {settings.enableOcr ? 'Enabled (Local)' : 'Disabled'}
              </span>
            </div>
            <div className="pt-3 flex items-center justify-between gap-2">
              <span>Visual Sensitivity Check</span>
              <span className="font-semibold text-[#0B162C]">
                {settings.enableVisualClassifier
                  ? `Active (${settings.visualSensitivityThreshold})`
                  : 'Disabled'}
              </span>
            </div>
            <div className="pt-3 flex items-center justify-between gap-2">
              <span>Auto EXIF / GPS Strip</span>
              <span className="font-semibold text-[#0B162C]">
                {settings.autoStripExifDefault ? 'Enabled' : 'Manual'}
              </span>
            </div>
            <div className="pt-3 space-y-1.5">
              <p className="font-semibold text-[#0B162C]">Quick Privacy Practices</p>
              <ul className="text-xs text-slate-600 space-y-1.5 list-disc pl-4">
                <li>
                  Even cropped screenshots can retain embedded EXIF metadata unless re-encoded.
                </li>
                <li>
                  Drawing a box over PDF text does not remove selectable text unless pages are
                  flattened.
                </li>
                <li>
                  Automated pattern checks reduce accidental leaks but never guarantee complete
                  safety.
                </li>
              </ul>
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}
