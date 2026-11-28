import React, { useEffect, useRef, useState } from 'react';
import {
  ArrowRight,
  Crop,
  Eraser,
  Eye,
  Redo2,
  RotateCcw,
  Trash2,
  Undo2,
} from 'lucide-react';
import {
  ItemProtectionState,
  NormalizedBox,
  RedactionMode,
  RedactionRegion,
  ScanReport,
  ScannedItemResult,
} from '../domain/types.ts';
import { renderProtectedCanvas } from '../engine/protectionEngine.ts';
import { generateRedactedText } from '../engine/textRiskDetector.ts';

interface ProtectionEditorViewProps {
  report: ScanReport;
  protectionStates: Record<string, ItemProtectionState>;
  imageElements: Map<string, HTMLImageElement>;
  pdfCanvases: Map<string, Map<number, HTMLCanvasElement>>;
  onUpdateProtectionState: (itemId: string, nextState: ItemProtectionState) => void;
  onSaveAndReview: () => Promise<void>;
  onBackToReport: () => void;
  isSaving: boolean;
}

export function ProtectionEditorView({
  report,
  protectionStates,
  imageElements,
  pdfCanvases,
  onUpdateProtectionState,
  onSaveAndReview,
  onBackToReport,
  isSaving,
}: ProtectionEditorViewProps) {
  const [selectedItemIdx, setSelectedItemIdx] = useState(0);
  const currentScanned: ScannedItemResult | undefined =
    report.items[selectedItemIdx] ?? report.items[0];
  const item = currentScanned?.item;

  const [selectedPage, setSelectedPage] = useState(1);
  const [drawMode, setDrawMode] = useState<'redact' | 'crop'>('redact');
  const [activeTool, setActiveTool] = useState<RedactionMode>('blur');
  const [intensity, setIntensity] = useState(16);
  const [showOriginal, setShowOriginal] = useState(false);

  // Undo/Redo stacks per item
  const [undoStacks, setUndoStacks] = useState<Record<string, ItemProtectionState[]>>({});
  const [redoStacks, setRedoStacks] = useState<Record<string, ItemProtectionState[]>>({});

  // Canvas pointer drawing state
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [dragStart, setDragStart] = useState<{ x: number; y: number } | null>(null);
  const [dragCurrent, setDragCurrent] = useState<{ x: number; y: number } | null>(null);

  const state: ItemProtectionState | undefined = item ? protectionStates[item.id] : undefined;

  useEffect(() => {
    setSelectedPage(1);
  }, [item?.id]);

  const commitState = (next: ItemProtectionState) => {
    if (!item || !state) return;
    setUndoStacks((prev) => ({
      ...prev,
      [item.id]: [...(prev[item.id] ?? []).slice(-19), state],
    }));
    setRedoStacks((prev) => ({ ...prev, [item.id]: [] }));
    onUpdateProtectionState(item.id, next);
  };

  const handleUndo = () => {
    if (!item || !state) return;
    const stack = undoStacks[item.id] ?? [];
    if (stack.length === 0) return;
    const previous = stack[stack.length - 1];
    setUndoStacks((prev) => ({ ...prev, [item.id]: stack.slice(0, -1) }));
    setRedoStacks((prev) => ({
      ...prev,
      [item.id]: [...(prev[item.id] ?? []), state],
    }));
    onUpdateProtectionState(item.id, previous);
  };

  const handleRedo = () => {
    if (!item || !state) return;
    const stack = redoStacks[item.id] ?? [];
    if (stack.length === 0) return;
    const next = stack[stack.length - 1];
    setRedoStacks((prev) => ({ ...prev, [item.id]: stack.slice(0, -1) }));
    setUndoStacks((prev) => ({
      ...prev,
      [item.id]: [...(prev[item.id] ?? []), state],
    }));
    onUpdateProtectionState(item.id, next);
  };

  // Render active canvas preview
  useEffect(() => {
    if (!item || !state || !canvasRef.current) return;
    const canvas = canvasRef.current;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let source: HTMLImageElement | HTMLCanvasElement | undefined;
    if (item.kind === 'image') {
      source = imageElements.get(item.id);
    } else if (item.kind === 'pdf') {
      source = pdfCanvases.get(item.id)?.get(selectedPage);
    }
    if (!source) return;

    if (showOriginal) {
      const w = source instanceof HTMLImageElement ? source.naturalWidth : source.width;
      const h = source instanceof HTMLImageElement ? source.naturalHeight : source.height;
      canvas.width = Math.max(1, w);
      canvas.height = Math.max(1, h);
      ctx.drawImage(source, 0, 0, canvas.width, canvas.height);
    } else {
      const rendered = renderProtectedCanvas(
        source,
        state,
        item.kind === 'pdf' ? selectedPage : undefined
      );
      canvas.width = rendered.width;
      canvas.height = rendered.height;
      ctx.drawImage(rendered, 0, 0);
    }

    // Draw interactive selection box while dragging
    if (dragStart && dragCurrent) {
      const x = Math.min(dragStart.x, dragCurrent.x) * canvas.width;
      const y = Math.min(dragStart.y, dragCurrent.y) * canvas.height;
      const w = Math.abs(dragCurrent.x - dragStart.x) * canvas.width;
      const h = Math.abs(dragCurrent.y - dragStart.y) * canvas.height;

      ctx.save();
      ctx.strokeStyle = drawMode === 'crop' ? '#06B6D4' : '#EF4444';
      ctx.lineWidth = Math.max(2, canvas.width * 0.004);
      ctx.setLineDash([8, 6]);
      ctx.strokeRect(x, y, w, h);
      ctx.fillStyle =
        drawMode === 'crop' ? 'rgba(6, 182, 212, 0.16)' : 'rgba(239, 68, 68, 0.18)';
      ctx.fillRect(x, y, w, h);
      ctx.restore();
    }
  }, [
    item,
    state,
    selectedPage,
    showOriginal,
    dragStart,
    dragCurrent,
    drawMode,
    imageElements,
    pdfCanvases,
  ]);

  const getNormalizedPointer = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const x = Math.max(0, Math.min(1, (e.clientX - rect.left) / Math.max(1, rect.width)));
    const y = Math.max(0, Math.min(1, (e.clientY - rect.top) / Math.max(1, rect.height)));
    return { x, y };
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (showOriginal || (state?.cropRect && drawMode === 'redact')) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    const pt = getNormalizedPointer(e);
    setDragStart(pt);
    setDragCurrent(pt);
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!dragStart) return;
    setDragCurrent(getNormalizedPointer(e));
  };

  const handlePointerUp = () => {
    if (!dragStart || !dragCurrent || !item || !state) {
      setDragStart(null);
      setDragCurrent(null);
      return;
    }

    const x = Math.min(dragStart.x, dragCurrent.x);
    const y = Math.min(dragStart.y, dragCurrent.y);
    const width = Math.abs(dragCurrent.x - dragStart.x);
    const height = Math.abs(dragCurrent.y - dragStart.y);

    setDragStart(null);
    setDragCurrent(null);

    if (width < 0.015 || height < 0.015) return;

    const box: NormalizedBox = { x, y, width, height };

    if (drawMode === 'crop' && item.kind === 'image') {
      commitState({ ...state, cropRect: box });
      setDrawMode('redact');
      return;
    }

    const newRegion: RedactionRegion = {
      id: `manual_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      itemId: item.id,
      pageNumber: item.kind === 'pdf' ? selectedPage : undefined,
      box,
      mode: activeTool,
      intensity,
      source: 'manual',
      label: `Manual ${activeTool}`,
    };

    commitState({
      ...state,
      regions: [...state.regions, newRegion],
    });
  };

  if (!currentScanned || !item || !state) {
    return null;
  }

  const pageNumbers =
    item.kind === 'pdf'
      ? Array.from(pdfCanvases.get(item.id)?.keys() ?? []).sort((a, b) => a - b)
      : [];

  const visibleRegions = state.regions.filter(
    (r) => item.kind !== 'pdf' || r.pageNumber === undefined || r.pageNumber === selectedPage
  );

  const canUndo = (undoStacks[item.id]?.length ?? 0) > 0;
  const canRedo = (redoStacks[item.id]?.length ?? 0) > 0;

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <p className="text-xs font-medium text-cyan-700">Step 04 · Protect Content</p>
          <h1 className="text-2xl sm:text-3xl font-bold text-[#0B162C] mt-1">
            Protection & Redaction Editor
          </h1>
          <p className="text-sm text-slate-600 mt-0.5">
            Changes create a separate protected copy — your original file stays untouched.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <button
            type="button"
            onClick={onBackToReport}
            className="min-h-[42px] px-4 py-2 text-sm font-medium text-slate-700 bg-white border border-slate-300 hover:bg-slate-50 rounded-xl"
          >
            Back to Report
          </button>
          <button
            type="button"
            disabled={isSaving}
            onClick={() => void onSaveAndReview()}
            className="min-h-[44px] px-5 py-2.5 bg-[#0B162C] hover:bg-[#132445] disabled:opacity-60 text-white text-sm font-semibold rounded-xl inline-flex items-center gap-2 transition-colors whitespace-nowrap"
          >
            <span>{isSaving ? 'Generating Protected Copy...' : 'Save Protected Copy & Review'}</span>
            <ArrowRight className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* Multi-item switcher */}
      {report.items.length > 1 && (
        <div className="flex items-center gap-2 overflow-x-auto pb-1">
          {report.items.map((it, idx) => (
            <button
              key={it.item.id}
              type="button"
              onClick={() => setSelectedItemIdx(idx)}
              className={`min-h-[40px] px-4 py-2 rounded-xl text-sm font-medium border whitespace-nowrap shrink-0 ${
                idx === selectedItemIdx
                  ? 'bg-[#0B162C] text-white border-[#0B162C]'
                  : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
              }`}
            >
              {it.item.name}
            </button>
          ))}
        </div>
      )}

      {item.kind === 'text' ? (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <div className="bg-white border border-slate-200 rounded-2xl p-6 space-y-3">
            <h2 className="text-sm font-semibold text-[#0B162C]">Original Text (Read-Only)</h2>
            <pre className="p-4 rounded-xl bg-slate-50 border border-slate-200 text-xs font-mono text-slate-700 whitespace-pre-wrap min-h-[260px] max-h-[420px] overflow-y-auto">
              {item.textContent}
            </pre>
          </div>

          <div className="bg-white border border-slate-200 rounded-2xl p-6 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <h2 className="text-sm font-semibold text-[#0B162C]">
                Protected Text Copy (Editable)
              </h2>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() =>
                    commitState({
                      ...state,
                      redactedTextOverride: generateRedactedText(
                        item.textContent ?? '',
                        currentScanned.findings
                      ),
                    })
                  }
                  className="min-h-[36px] px-3 py-1.5 bg-cyan-700 hover:bg-cyan-800 text-white text-xs font-semibold rounded-lg"
                >
                  Auto-Redact Detected Risks
                </button>
                <button
                  type="button"
                  onClick={() =>
                    commitState({
                      ...state,
                      redactedTextOverride: item.textContent ?? '',
                    })
                  }
                  className="min-h-[36px] px-3 py-1.5 bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-medium rounded-lg"
                >
                  Reset
                </button>
              </div>
            </div>

            <textarea
              rows={12}
              value={
                state.redactedTextOverride !== undefined
                  ? state.redactedTextOverride
                  : generateRedactedText(item.textContent ?? '', currentScanned.findings)
              }
              onChange={(e) =>
                commitState({
                  ...state,
                  redactedTextOverride: e.target.value,
                })
              }
              className="w-full p-4 rounded-xl border border-slate-300 font-mono text-xs text-[#0B162C] focus:outline-none focus:border-cyan-600"
            />
          </div>
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
          {/* Canvas Workspace */}
          <div className="lg:col-span-8 bg-white border border-slate-200 rounded-2xl p-5 space-y-4">
            {/* Toolbar */}
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-4">
              <div className="flex flex-wrap items-center gap-2">
                {(['blur', 'pixelate', 'solid'] as RedactionMode[]).map((mode) => (
                  <button
                    key={mode}
                    type="button"
                    onClick={() => {
                      setDrawMode('redact');
                      setActiveTool(mode);
                    }}
                    className={`min-h-[40px] px-3.5 py-2 rounded-xl text-xs font-semibold capitalize border transition-colors ${
                      drawMode === 'redact' && activeTool === mode
                        ? 'bg-[#0B162C] text-white border-[#0B162C]'
                        : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100'
                    }`}
                  >
                    {mode === 'solid' ? 'Solid Redact' : mode}
                  </button>
                ))}

                {item.kind === 'image' && (
                  <button
                    type="button"
                    onClick={() => setDrawMode(drawMode === 'crop' ? 'redact' : 'crop')}
                    className={`min-h-[40px] px-3.5 py-2 rounded-xl text-xs font-semibold inline-flex items-center gap-1.5 border transition-colors ${
                      drawMode === 'crop'
                        ? 'bg-cyan-700 text-white border-cyan-700'
                        : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100'
                    }`}
                  >
                    <Crop className="w-3.5 h-3.5" />
                    <span>Crop</span>
                  </button>
                )}
              </div>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  disabled={!canUndo}
                  onClick={handleUndo}
                  title="Undo"
                  className="min-w-[40px] min-h-[40px] flex items-center justify-center rounded-xl border border-slate-200 text-slate-700 hover:bg-slate-50 disabled:opacity-40"
                >
                  <Undo2 className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  disabled={!canRedo}
                  onClick={handleRedo}
                  title="Redo"
                  className="min-w-[40px] min-h-[40px] flex items-center justify-center rounded-xl border border-slate-200 text-slate-700 hover:bg-slate-50 disabled:opacity-40"
                >
                  <Redo2 className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={() => setShowOriginal((v) => !v)}
                  className={`min-h-[40px] px-3.5 py-2 rounded-xl text-xs font-semibold inline-flex items-center gap-1.5 border ${
                    showOriginal
                      ? 'bg-amber-50 text-amber-900 border-amber-300'
                      : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100'
                  }`}
                >
                  <Eye className="w-3.5 h-3.5" />
                  <span>{showOriginal ? 'Viewing Original' : 'Compare Original'}</span>
                </button>
              </div>
            </div>

            {/* PDF Page Switcher */}
            {item.kind === 'pdf' && pageNumbers.length > 0 && (
              <div className="flex items-center gap-2 overflow-x-auto">
                <span className="text-xs font-medium text-slate-500 shrink-0">PDF Page:</span>
                {pageNumbers.map((pg) => (
                  <button
                    key={pg}
                    type="button"
                    onClick={() => setSelectedPage(pg)}
                    className={`min-h-[34px] px-3 py-1 rounded-lg text-xs font-semibold tabular-nums border ${
                      selectedPage === pg
                        ? 'bg-cyan-700 text-white border-cyan-700'
                        : 'bg-white text-slate-700 border-slate-200'
                    }`}
                  >
                    Page {pg}
                  </button>
                ))}
              </div>
            )}

            <p className="text-xs text-slate-500">
              {showOriginal
                ? 'Showing unmodified original preview. Toggle off to continue editing.'
                : state.cropRect && drawMode === 'redact'
                  ? 'Crop active. Reset crop below if you want to draw additional regions.'
                  : drawMode === 'crop'
                    ? 'Click and drag across the image to set the cropped output boundary.'
                    : `Click and drag across any sensitive text or visual area to apply ${activeTool}.`}
            </p>

            {/* Interactive Canvas */}
            <div className="rounded-xl overflow-hidden border border-slate-200 bg-slate-100 flex items-center justify-center">
              <canvas
                ref={canvasRef}
                onPointerDown={handlePointerDown}
                onPointerMove={handlePointerMove}
                onPointerUp={handlePointerUp}
                className="max-w-full max-h-[560px] w-auto h-auto touch-none cursor-crosshair select-none"
              />
            </div>
          </div>

          {/* Controls & Regions Panel */}
          <div className="lg:col-span-4 space-y-5">
            <div className="bg-white border border-slate-200 rounded-2xl p-5 space-y-5">
              <div className="space-y-2">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-semibold text-[#0B162C]">Effect Strength</span>
                  <span className="font-mono text-slate-600 tabular-nums">{intensity}</span>
                </div>
                <input
                  type="range"
                  min={6}
                  max={28}
                  value={intensity}
                  onChange={(e) => setIntensity(Number(e.target.value))}
                  className="w-full accent-cyan-600"
                />
              </div>

              {/* Whole-image protection */}
              <div className="border-t border-slate-100 pt-4 space-y-2.5">
                <p className="text-xs font-semibold text-[#0B162C]">Whole-Image Protection</p>
                <div className="grid grid-cols-3 gap-2">
                  <button
                    type="button"
                    onClick={() =>
                      commitState({
                        ...state,
                        wholeImageMode: state.wholeImageMode === 'blur' ? null : 'blur',
                        wholeImageIntensity: intensity,
                      })
                    }
                    className={`min-h-[38px] px-2.5 py-1.5 rounded-lg text-xs font-semibold border ${
                      state.wholeImageMode === 'blur'
                        ? 'bg-[#0B162C] text-white border-[#0B162C]'
                        : 'bg-slate-50 text-slate-700 border-slate-200'
                    }`}
                  >
                    Full Blur
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      commitState({
                        ...state,
                        wholeImageMode:
                          state.wholeImageMode === 'pixelate' ? null : 'pixelate',
                        wholeImageIntensity: intensity,
                      })
                    }
                    className={`min-h-[38px] px-2.5 py-1.5 rounded-lg text-xs font-semibold border ${
                      state.wholeImageMode === 'pixelate'
                        ? 'bg-[#0B162C] text-white border-[#0B162C]'
                        : 'bg-slate-50 text-slate-700 border-slate-200'
                    }`}
                  >
                    Full Pixelate
                  </button>
                  <button
                    type="button"
                    onClick={() => commitState({ ...state, wholeImageMode: null })}
                    className="min-h-[38px] px-2.5 py-1.5 rounded-lg text-xs font-medium bg-slate-50 text-slate-600 border border-slate-200 hover:bg-slate-100"
                  >
                    Clear
                  </button>
                </div>
              </div>

              {/* Metadata & Crop Controls */}
              {item.kind === 'image' && (
                <div className="border-t border-slate-100 pt-4 space-y-3">
                  <label className="flex items-start gap-2.5 text-xs text-slate-700 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={state.stripMetadata}
                      onChange={(e) =>
                        commitState({ ...state, stripMetadata: e.target.checked })
                      }
                      className="mt-0.5 accent-cyan-600"
                    />
                    <span>
                      <strong className="text-[#0B162C] block">
                        Strip EXIF & GPS Location Metadata
                      </strong>
                      Protected copy is re-encoded without GPS coordinates or camera tags.
                    </span>
                  </label>

                  {state.cropRect && (
                    <button
                      type="button"
                      onClick={() => commitState({ ...state, cropRect: null })}
                      className="w-full min-h-[38px] px-3 py-1.5 rounded-lg text-xs font-medium bg-slate-100 hover:bg-slate-200 text-slate-700 inline-flex items-center justify-center gap-1.5"
                    >
                      <RotateCcw className="w-3.5 h-3.5" />
                      <span>Reset Crop Area</span>
                    </button>
                  )}
                </div>
              )}

              {/* Active Redaction Regions */}
              <div className="border-t border-slate-100 pt-4 space-y-3">
                <div className="flex items-center justify-between">
                  <p className="text-xs font-semibold text-[#0B162C]">
                    Applied Regions ({visibleRegions.length})
                  </p>
                  {visibleRegions.length > 0 && (
                    <button
                      type="button"
                      onClick={() =>
                        commitState({
                          ...state,
                          regions: state.regions.filter(
                            (r) =>
                              item.kind === 'pdf' &&
                              r.pageNumber !== undefined &&
                              r.pageNumber !== selectedPage
                          ),
                        })
                      }
                      className="text-xs text-slate-500 hover:text-red-600 inline-flex items-center gap-1"
                    >
                      <Eraser className="w-3 h-3" />
                      <span>Clear Page</span>
                    </button>
                  )}
                </div>

                {visibleRegions.length === 0 ? (
                  <p className="text-xs text-slate-500">
                    No region masks on this view yet. Drag on the image to mask sensitive details.
                  </p>
                ) : (
                  <div className="space-y-2 max-h-56 overflow-y-auto pr-1">
                    {visibleRegions.map((reg) => (
                      <div
                        key={reg.id}
                        className="flex items-center justify-between gap-2 p-2.5 rounded-xl border border-slate-200 bg-slate-50 text-xs"
                      >
                        <div className="min-w-0">
                          <p className="font-medium text-[#0B162C] truncate">{reg.label}</p>
                          <p className="text-[11px] text-slate-500 capitalize">
                            {reg.mode} · {reg.source}
                          </p>
                        </div>
                        <button
                          type="button"
                          aria-label={`Delete ${reg.label}`}
                          onClick={() =>
                            commitState({
                              ...state,
                              regions: state.regions.filter((r) => r.id !== reg.id),
                            })
                          }
                          className="min-w-[32px] min-h-[32px] flex items-center justify-center text-slate-400 hover:text-red-600"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
