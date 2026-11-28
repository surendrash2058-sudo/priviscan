import React, { useRef, useState } from 'react';
import {
  AlertTriangle,
  FileText,
  Image as ImageIcon,
  MessageSquareText,
  Trash2,
  Upload,
} from 'lucide-react';
import { ContentInputItem, PrivacySettings, formatBytes } from '../domain/types.ts';

interface SelectContentViewProps {
  items: ContentInputItem[];
  settings: PrivacySettings;
  presetKind?: 'image' | 'pdf' | 'text';
  onAddItems: (newItems: ContentInputItem[]) => void;
  onRemoveItem: (id: string) => void;
  onClearItems: () => void;
  onRunScan: () => void;
  onBack: () => void;
}

export function SelectContentView({
  items,
  settings,
  presetKind,
  onAddItems,
  onRemoveItem,
  onClearItems,
  onRunScan,
  onBack,
}: SelectContentViewProps) {
  const imageInputRef = useRef<HTMLInputElement>(null);
  const pdfInputRef = useRef<HTMLInputElement>(null);
  const textFileInputRef = useRef<HTMLInputElement>(null);

  const [pastedText, setPastedText] = useState('');
  const [textLabel, setTextLabel] = useState('Pasted Message');
  const [validationAlert, setValidationAlert] = useState<string | null>(null);
  const [isDragging, setIsDragging] = useState(false);

  const maxBytes = settings.maxFileSizeMb * 1024 * 1024;

  const processFiles = async (fileList: FileList | File[]) => {
    const files = Array.from(fileList);
    if (files.length === 0) return;

    const accepted: ContentInputItem[] = [];
    const errors: string[] = [];

    for (const file of files) {
      const lower = file.name.toLowerCase();
      const isImage =
        file.type.startsWith('image/') || /\.(png|jpe?g|webp|gif|bmp)$/i.test(lower);
      const isPdf = file.type === 'application/pdf' || lower.endsWith('.pdf');
      const isText =
        file.type.startsWith('text/') ||
        /\.(txt|csv|json|log|md|xml|yml|yaml|env)$/i.test(lower);

      if (!isImage && !isPdf && !isText) {
        errors.push(`"${file.name}" is an unsupported file format.`);
        continue;
      }

      if (file.size === 0) {
        errors.push(`"${file.name}" is empty (0 bytes).`);
        continue;
      }

      if (file.size > maxBytes) {
        errors.push(
          `"${file.name}" (${formatBytes(file.size)}) exceeds the ${settings.maxFileSizeMb} MB limit.`
        );
        continue;
      }

      if (isText) {
        const text = await file.text();
        accepted.push({
          id: `txt_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
          kind: 'text',
          name: file.name,
          mimeType: file.type || 'text/plain',
          sizeBytes: file.size,
          file,
          textContent: text,
          addedAt: Date.now(),
        });
      } else if (isPdf) {
        accepted.push({
          id: `pdf_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
          kind: 'pdf',
          name: file.name,
          mimeType: 'application/pdf',
          sizeBytes: file.size,
          file,
          addedAt: Date.now(),
        });
      } else if (isImage) {
        accepted.push({
          id: `img_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
          kind: 'image',
          name: file.name,
          mimeType: file.type || 'image/jpeg',
          sizeBytes: file.size,
          file,
          previewUrl: URL.createObjectURL(file),
          addedAt: Date.now(),
        });
      }
    }

    if (errors.length > 0) {
      setValidationAlert(errors.join(' '));
    } else {
      setValidationAlert(null);
    }

    if (accepted.length > 0) {
      onAddItems(accepted);
    }
  };

  const handleAddPastedText = () => {
    const trimmed = pastedText.trim();
    if (!trimmed) {
      setValidationAlert('Enter or paste text before adding it to the scan queue.');
      return;
    }
    setValidationAlert(null);
    onAddItems([
      {
        id: `paste_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
        kind: 'text',
        name: textLabel.trim() || 'Pasted Message',
        mimeType: 'text/plain',
        sizeBytes: new Blob([trimmed]).size,
        textContent: trimmed,
        addedAt: Date.now(),
      },
    ]);
    setPastedText('');
  };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    setIsDragging(false);
    if (e.dataTransfer.files?.length) {
      void processFiles(e.dataTransfer.files);
    }
  };

  return (
    <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-8">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <p className="text-xs font-medium text-cyan-700">Step 01 · Select Content</p>
          <h1 className="text-2xl sm:text-3xl font-bold text-[#0B162C] mt-1">
            Choose Photos, PDFs, or Text to Inspect
          </h1>
        </div>
        <button
          type="button"
          onClick={onBack}
          className="self-start sm:self-auto min-h-[40px] px-4 py-2 text-sm font-medium text-slate-700 bg-white border border-slate-300 hover:bg-slate-50 rounded-lg transition-colors whitespace-nowrap"
        >
          Back to Dashboard
        </button>
      </div>

      {validationAlert && (
        <div
          role="alert"
          className="bg-amber-50 border border-amber-200 rounded-xl p-4 flex items-start gap-3 text-sm text-amber-900"
        >
          <AlertTriangle className="w-5 h-5 text-amber-600 shrink-0 mt-0.5" />
          <div>
            <p className="font-semibold">File validation warning</p>
            <p className="text-amber-800 mt-0.5">{validationAlert}</p>
          </div>
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
        {/* Left: Input Pickers */}
        <div className="lg:col-span-7 space-y-6">
          <div
            onDragOver={(e) => {
              e.preventDefault();
              setIsDragging(true);
            }}
            onDragLeave={() => setIsDragging(false)}
            onDrop={handleDrop}
            className={`bg-white border-2 border-dashed rounded-2xl p-8 text-center transition-colors space-y-5 ${
              isDragging ? 'border-cyan-500 bg-cyan-50/40' : 'border-slate-300'
            }`}
          >
            <div className="w-12 h-12 rounded-xl bg-[#0B162C] text-cyan-400 flex items-center justify-center mx-auto">
              <Upload className="w-6 h-6" />
            </div>
            <div className="space-y-1.5">
              <h2 className="text-lg font-semibold text-[#0B162C]">
                Drop files here or pick by format
              </h2>
              <p className="text-sm text-slate-600">
                Original files are never modified. All analysis happens locally in your browser.
              </p>
            </div>

            <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
              <button
                type="button"
                onClick={() => imageInputRef.current?.click()}
                className={`min-h-[44px] px-4 py-2.5 rounded-xl text-sm font-semibold inline-flex items-center gap-2 transition-colors whitespace-nowrap ${
                  presetKind === 'image'
                    ? 'bg-[#0B162C] text-white'
                    : 'bg-slate-100 hover:bg-slate-200 text-[#0B162C]'
                }`}
              >
                <ImageIcon className="w-4 h-4" />
                <span>Select Photos (Multi)</span>
              </button>

              <button
                type="button"
                onClick={() => pdfInputRef.current?.click()}
                className={`min-h-[44px] px-4 py-2.5 rounded-xl text-sm font-semibold inline-flex items-center gap-2 transition-colors whitespace-nowrap ${
                  presetKind === 'pdf'
                    ? 'bg-[#0B162C] text-white'
                    : 'bg-slate-100 hover:bg-slate-200 text-[#0B162C]'
                }`}
              >
                <FileText className="w-4 h-4" />
                <span>Select PDF</span>
              </button>

              <button
                type="button"
                onClick={() => textFileInputRef.current?.click()}
                className="min-h-[44px] px-4 py-2.5 rounded-xl text-sm font-semibold bg-slate-100 hover:bg-slate-200 text-[#0B162C] inline-flex items-center gap-2 transition-colors whitespace-nowrap"
              >
                <MessageSquareText className="w-4 h-4" />
                <span>Select Text File</span>
              </button>
            </div>

            <input
              ref={imageInputRef}
              type="file"
              accept="image/*"
              multiple
              className="hidden"
              onChange={(e) => {
                if (e.target.files) void processFiles(e.target.files);
                e.target.value = '';
              }}
            />
            <input
              ref={pdfInputRef}
              type="file"
              accept="application/pdf,.pdf"
              multiple
              className="hidden"
              onChange={(e) => {
                if (e.target.files) void processFiles(e.target.files);
                e.target.value = '';
              }}
            />
            <input
              ref={textFileInputRef}
              type="file"
              accept=".txt,.csv,.json,.log,.md,text/plain"
              multiple
              className="hidden"
              onChange={(e) => {
                if (e.target.files) void processFiles(e.target.files);
                e.target.value = '';
              }}
            />
          </div>

          {/* Paste or Enter Text */}
          <div className="bg-white border border-slate-200 rounded-2xl p-6 space-y-4">
            <div className="flex items-center justify-between gap-4">
              <h2 className="text-base font-semibold text-[#0B162C]">
                Paste or Type Text / Message
              </h2>
              <input
                type="text"
                aria-label="Message label"
                value={textLabel}
                onChange={(e) => setTextLabel(e.target.value)}
                className="text-xs px-3 py-1.5 border border-slate-200 rounded-lg text-slate-700 focus:outline-none focus:border-cyan-600"
                placeholder="Label (e.g. WhatsApp Draft)"
              />
            </div>

            <textarea
              rows={5}
              value={pastedText}
              onChange={(e) => setPastedText(e.target.value)}
              placeholder="Paste a message, email draft, log snippet, or note to check for emails, phone numbers, OTPs, passwords, cards, IDs, or addresses..."
              className="w-full rounded-xl border border-slate-200 p-3.5 text-sm text-[#0B162C] placeholder:text-slate-400 focus:outline-none focus:border-cyan-600 resize-y"
            />

            <div className="flex items-center justify-between gap-4">
              <span className="text-xs text-slate-500 tabular-nums">
                {pastedText.length} characters
              </span>
              <button
                type="button"
                onClick={handleAddPastedText}
                className="min-h-[42px] px-4 py-2 bg-slate-900 hover:bg-slate-800 text-white text-sm font-medium rounded-xl transition-colors whitespace-nowrap"
              >
                Add Text to Queue
              </button>
            </div>
          </div>
        </div>

        {/* Right: Staged Queue */}
        <div className="lg:col-span-5 bg-white border border-slate-200 rounded-2xl p-6 space-y-5">
          <div className="flex items-center justify-between gap-4 border-b border-slate-100 pb-4">
            <div>
              <h2 className="text-base font-semibold text-[#0B162C]">
                Selected Items ({items.length})
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Ready for local privacy inspection
              </p>
            </div>
            {items.length > 0 && (
              <button
                type="button"
                onClick={onClearItems}
                className="text-xs font-medium text-slate-500 hover:text-red-700 transition-colors"
              >
                Clear All
              </button>
            )}
          </div>

          {items.length === 0 ? (
            <div className="py-12 text-center space-y-2">
              <p className="text-sm font-medium text-slate-700">No content queued yet</p>
              <p className="text-xs text-slate-500">
                Select one or more photos, a PDF, or paste text on the left to start scanning.
              </p>
            </div>
          ) : (
            <div className="space-y-3 max-h-[380px] overflow-y-auto pr-1">
              {items.map((item) => (
                <div
                  key={item.id}
                  className="flex items-center justify-between gap-3 p-3 rounded-xl border border-slate-200 bg-slate-50/60"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    {item.kind === 'image' && item.previewUrl ? (
                      <img
                        src={item.previewUrl}
                        alt={item.name}
                        className="w-12 h-12 rounded-lg object-cover border border-slate-200 shrink-0"
                      />
                    ) : (
                      <div className="w-12 h-12 rounded-lg bg-[#0B162C] text-cyan-400 flex items-center justify-center shrink-0">
                        {item.kind === 'pdf' ? (
                          <FileText className="w-5 h-5" />
                        ) : (
                          <MessageSquareText className="w-5 h-5" />
                        )}
                      </div>
                    )}
                    <div className="min-w-0">
                      <p className="text-sm font-medium text-[#0B162C] truncate">{item.name}</p>
                      <p className="text-xs text-slate-500 tabular-nums">
                        {item.kind.toUpperCase()} · {formatBytes(item.sizeBytes)}
                      </p>
                    </div>
                  </div>
                  <button
                    type="button"
                    aria-label={`Remove ${item.name}`}
                    onClick={() => onRemoveItem(item.id)}
                    className="min-w-[40px] min-h-[40px] flex items-center justify-center text-slate-400 hover:text-red-600 rounded-lg transition-colors shrink-0"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              ))}
            </div>
          )}

          <button
            type="button"
            disabled={items.length === 0}
            onClick={onRunScan}
            className="w-full min-h-[48px] px-5 py-3 bg-[#0B162C] hover:bg-[#132445] disabled:bg-slate-200 disabled:text-slate-400 text-white text-sm font-semibold rounded-xl transition-colors"
          >
            Run Privacy Scan ({items.length})
          </button>
        </div>
      </div>
    </div>
  );
}
