import React, { useState, useRef, useEffect, useCallback } from 'react';
import {
  X,
  Square,
  EyeOff,
  Trash2,
  Check,
  Undo2,
  Redo2,
  ArrowUpRight,
  CircleDot,
  Droplets,
  Layers,
} from 'lucide-react';
import { PoCEvidence, PoCAnnotation, PoCAnnotationType } from '../types/vapt';
import { rasterizePoCToDataUrl } from '../utils/reportExporter';

interface PoCAnnotatorModalProps {
  poc: PoCEvidence;
  onSave: (updatedPoc: PoCEvidence) => void;
  onClose: () => void;
}

const TOOL_LABELS: Record<PoCAnnotationType, string> = {
  highlight: 'Highlight Box',
  blur: 'Pixel Blur PII',
  redact: 'Solid Redact',
  arrow: 'Pointer Arrow',
  step: 'Step Pin',
};

export const PoCAnnotatorModal: React.FC<PoCAnnotatorModalProps> = ({
  poc,
  onSave,
  onClose,
}) => {
  // Always edit against the preserved clean original screenshot
  const baseImageUrl = poc.originalDataUrl || poc.dataUrl;

  const [tool, setTool] = useState<PoCAnnotationType>('highlight');
  const [caption, setCaption] = useState(poc.caption);
  const [labelText, setLabelText] = useState('Vulnerable Parameter');

  // Undo / Redo history stack
  const [history, setHistory] = useState<PoCAnnotation[][]>([
    poc.annotations || [],
  ]);
  const [historyIdx, setHistoryIdx] = useState(0);
  const annotations = history[historyIdx] || [];

  const [dragStart, setDragStart] = useState<{ x: number; y: number } | null>(
    null
  );
  const [dragCurrent, setDragCurrent] = useState<{
    x: number;
    y: number;
  } | null>(null);
  const [saving, setSaving] = useState(false);

  const containerRef = useRef<HTMLDivElement>(null);

  const pushAnnotations = useCallback(
    (next: PoCAnnotation[]) => {
      setHistory((prev) => {
        const sliced = prev.slice(0, historyIdx + 1);
        return [...sliced, next];
      });
      setHistoryIdx((idx) => idx + 1);
    },
    [historyIdx]
  );

  const canUndo = historyIdx > 0;
  const canRedo = historyIdx < history.length - 1;

  const handleUndo = useCallback(() => {
    if (canUndo) setHistoryIdx((i) => i - 1);
  }, [canUndo]);

  const handleRedo = useCallback(() => {
    if (canRedo) setHistoryIdx((i) => i + 1);
  }, [canRedo]);

  // Keyboard shortcuts for Undo / Redo / Escape
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose();
        return;
      }
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'z') {
        e.preventDefault();
        if (e.shiftKey) handleRedo();
        else handleUndo();
      } else if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'y') {
        e.preventDefault();
        handleRedo();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [handleUndo, handleRedo, onClose]);

  const nextStepNumber =
    annotations
      .filter((a) => a.type === 'step')
      .reduce((m, a) => Math.max(m, a.stepNumber || 0), 0) + 1;

  const getRelativeCoords = (e: React.MouseEvent) => {
    if (!containerRef.current) return { x: 0, y: 0 };
    const rect = containerRef.current.getBoundingClientRect();
    const x = Math.max(
      0,
      Math.min(100, ((e.clientX - rect.left) / rect.width) * 100)
    );
    const y = Math.max(
      0,
      Math.min(100, ((e.clientY - rect.top) / rect.height) * 100)
    );
    return { x, y };
  };

  const handleMouseDown = (e: React.MouseEvent) => {
    const coords = getRelativeCoords(e);
    if (tool === 'step') {
      const created: PoCAnnotation = {
        id: `ann-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        type: 'step',
        x: coords.x,
        y: coords.y,
        w: 0,
        h: 0,
        stepNumber: nextStepNumber,
        label: `Step ${nextStepNumber}`,
      };
      pushAnnotations([...annotations, created]);
      return;
    }
    setDragStart(coords);
    setDragCurrent(coords);
  };

  const handleMouseMove = (e: React.MouseEvent) => {
    if (!dragStart) return;
    setDragCurrent(getRelativeCoords(e));
  };

  const handleMouseUp = () => {
    if (!dragStart || !dragCurrent) {
      setDragStart(null);
      setDragCurrent(null);
      return;
    }

    if (tool === 'arrow') {
      const dist = Math.hypot(
        dragCurrent.x - dragStart.x,
        dragCurrent.y - dragStart.y
      );
      if (dist > 2) {
        pushAnnotations([
          ...annotations,
          {
            id: `ann-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
            type: 'arrow',
            x: dragStart.x,
            y: dragStart.y,
            x2: dragCurrent.x,
            y2: dragCurrent.y,
            w: 0,
            h: 0,
            label: 'Pointer Arrow',
          },
        ]);
      }
    } else {
      const x = Math.min(dragStart.x, dragCurrent.x);
      const y = Math.min(dragStart.y, dragCurrent.y);
      const w = Math.abs(dragCurrent.x - dragStart.x);
      const h = Math.abs(dragCurrent.y - dragStart.y);
      if (w > 2 && h > 2) {
        pushAnnotations([
          ...annotations,
          {
            id: `ann-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
            type: tool,
            x,
            y,
            w,
            h,
            label: tool === 'highlight' ? labelText : undefined,
          },
        ]);
      }
    }

    setDragStart(null);
    setDragCurrent(null);
  };

  const addQuickStamp = (stampType: PoCAnnotationType) => {
    const id = `ann-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`;
    if (stampType === 'step') {
      const offset = ((nextStepNumber - 1) % 5) * 10;
      pushAnnotations([
        ...annotations,
        {
          id,
          type: 'step',
          x: 16 + offset,
          y: 26 + (offset % 20),
          w: 0,
          h: 0,
          stepNumber: nextStepNumber,
          label: `Step ${nextStepNumber}`,
        },
      ]);
      return;
    }
    if (stampType === 'arrow') {
      pushAnnotations([
        ...annotations,
        {
          id,
          type: 'arrow',
          x: 18,
          y: 22,
          x2: 46,
          y2: 44,
          w: 0,
          h: 0,
          label: 'Pointer Arrow',
        },
      ]);
      return;
    }
    if (stampType === 'blur') {
      pushAnnotations([
        ...annotations,
        {
          id,
          type: 'blur',
          x: 24,
          y: 52,
          w: 44,
          h: 16,
          label: 'Blurred Token/PII',
        },
      ]);
      return;
    }
    pushAnnotations([
      ...annotations,
      {
        id,
        type: stampType,
        x: stampType === 'highlight' ? 12 : 28,
        y: stampType === 'highlight' ? 28 : 48,
        w: stampType === 'highlight' ? 68 : 42,
        h: stampType === 'highlight' ? 22 : 16,
        label:
          stampType === 'highlight'
            ? labelText || 'Evidence Highlight'
            : undefined,
      },
    ]);
  };

  const handleRemoveLayer = (id: string) => {
    pushAnnotations(annotations.filter((a) => a.id !== id));
  };

  const handleNonDestructiveSave = async () => {
    setSaving(true);
    const updated: PoCEvidence = {
      ...poc,
      caption,
      originalDataUrl: baseImageUrl,
      annotations,
    };
    // Rasterize fresh preview/export PNG while retaining originalDataUrl & editable layers!
    const bakedUrl = await rasterizePoCToDataUrl(updated);
    onSave({
      ...updated,
      dataUrl: bakedUrl,
      originalDataUrl: baseImageUrl,
      annotations,
    });
    setSaving(false);
    onClose();
  };

  const previewRect =
    dragStart && dragCurrent && tool !== 'arrow' && tool !== 'step'
      ? {
          x: Math.min(dragStart.x, dragCurrent.x),
          y: Math.min(dragStart.y, dragCurrent.y),
          w: Math.abs(dragCurrent.x - dragStart.x),
          h: Math.abs(dragCurrent.y - dragStart.y),
        }
      : null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/75 p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="poc-annotator-title"
    >
      <div className="w-full max-w-5xl rounded-xl border border-slate-200 bg-white shadow-2xl overflow-hidden">
        <div className="flex items-center justify-between border-b border-slate-200 bg-slate-900 px-6 py-4 text-white">
          <div>
            <h2 id="poc-annotator-title" className="text-base font-semibold">
              Non-Destructive PoC Annotator & Redaction Studio — PoC #{poc.orderNumber}
            </h2>
            <p className="text-xs text-slate-400">
              Original screenshot is preserved automatically. Draw highlight boxes, pixel-blur PII, pointer arrows, or numbered step callouts with full Undo/Redo.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close PoC Annotator"
            className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-800 hover:text-white"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="p-6 space-y-4 max-h-[82vh] overflow-y-auto">
          {/* Primary Tool Selector + Undo/Redo Bar */}
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-slate-200 bg-slate-50 p-3">
            <div className="flex flex-wrap items-center gap-1.5">
              <button
                type="button"
                onClick={() => setTool('highlight')}
                className={`flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap ${
                  tool === 'highlight'
                    ? 'bg-red-600 text-white'
                    : 'border border-slate-300 bg-white text-slate-700 hover:bg-slate-100'
                }`}
              >
                <Square className="h-3.5 w-3.5" />
                Highlight Box
              </button>
              <button
                type="button"
                onClick={() => setTool('blur')}
                className={`flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap ${
                  tool === 'blur'
                    ? 'bg-sky-700 text-white'
                    : 'border border-slate-300 bg-white text-slate-700 hover:bg-slate-100'
                }`}
              >
                <Droplets className="h-3.5 w-3.5" />
                Blur PII
              </button>
              <button
                type="button"
                onClick={() => setTool('redact')}
                className={`flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap ${
                  tool === 'redact'
                    ? 'bg-slate-900 text-white'
                    : 'border border-slate-300 bg-white text-slate-700 hover:bg-slate-100'
                }`}
              >
                <EyeOff className="h-3.5 w-3.5" />
                Black Mask
              </button>
              <button
                type="button"
                onClick={() => setTool('arrow')}
                className={`flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap ${
                  tool === 'arrow'
                    ? 'bg-red-600 text-white'
                    : 'border border-slate-300 bg-white text-slate-700 hover:bg-slate-100'
                }`}
              >
                <ArrowUpRight className="h-3.5 w-3.5" />
                Arrow
              </button>
              <button
                type="button"
                onClick={() => setTool('step')}
                className={`flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap ${
                  tool === 'step'
                    ? 'bg-red-600 text-white'
                    : 'border border-slate-300 bg-white text-slate-700 hover:bg-slate-100'
                }`}
              >
                <CircleDot className="h-3.5 w-3.5" />
                Step Pin (#{nextStepNumber})
              </button>

              {tool === 'highlight' && (
                <input
                  type="text"
                  value={labelText}
                  onChange={(e) => setLabelText(e.target.value)}
                  placeholder="Callout label (optional)"
                  aria-label="Highlight callout label"
                  className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-800 w-40"
                />
              )}
            </div>

            <div className="flex items-center gap-1.5">
              <button
                type="button"
                disabled={!canUndo}
                onClick={handleUndo}
                title="Undo (Ctrl+Z)"
                aria-label="Undo last annotation"
                className="flex items-center gap-1 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-100 disabled:opacity-40 whitespace-nowrap"
              >
                <Undo2 className="h-3.5 w-3.5" />
                Undo
              </button>
              <button
                type="button"
                disabled={!canRedo}
                onClick={handleRedo}
                title="Redo (Ctrl+Y)"
                aria-label="Redo annotation"
                className="flex items-center gap-1 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-100 disabled:opacity-40 whitespace-nowrap"
              >
                <Redo2 className="h-3.5 w-3.5" />
                Redo
              </button>
              {annotations.length > 0 && (
                <button
                  type="button"
                  onClick={() => pushAnnotations([])}
                  className="flex items-center gap-1 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-600 hover:text-red-600 whitespace-nowrap"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                  Clear All ({annotations.length})
                </button>
              )}
            </div>
          </div>

          {/* Quick One-Click Stamp Bar (for rapid redaction & step numbering) */}
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
            <span className="text-slate-500">
              {tool === 'step'
                ? 'Click anywhere on the screenshot to drop a numbered step pin.'
                : tool === 'arrow'
                ? 'Click and drag to point an arrow toward the exploit evidence.'
                : 'Click and drag across any region to apply the selected box or redaction.'}
            </span>
            <div className="flex flex-wrap items-center gap-1.5">
              <button
                type="button"
                onClick={() => addQuickStamp('blur')}
                className="rounded border border-sky-200 bg-sky-50 px-2.5 py-1 text-[11px] font-semibold text-sky-800 hover:bg-sky-100 whitespace-nowrap"
              >
                + Stamp Blur Mask
              </button>
              <button
                type="button"
                onClick={() => addQuickStamp('arrow')}
                className="rounded border border-red-200 bg-red-50 px-2.5 py-1 text-[11px] font-semibold text-red-800 hover:bg-red-100 whitespace-nowrap"
              >
                + Stamp Arrow
              </button>
              <button
                type="button"
                onClick={() => addQuickStamp('step')}
                className="rounded border border-red-200 bg-red-50 px-2.5 py-1 text-[11px] font-semibold text-red-800 hover:bg-red-100 whitespace-nowrap"
              >
                + Stamp Step #{nextStepNumber}
              </button>
            </div>
          </div>

          {/* Interactive Non-Destructive Canvas Container */}
          <div
            ref={containerRef}
            onMouseDown={handleMouseDown}
            onMouseMove={handleMouseMove}
            onMouseUp={handleMouseUp}
            className="relative select-none overflow-hidden rounded-lg border-2 border-slate-300 bg-slate-950 cursor-crosshair"
          >
            <img
              src={baseImageUrl}
              alt={poc.caption}
              draggable={false}
              className="w-full h-auto block pointer-events-none"
            />

            {/* Box Annotations (Highlight / Redact / Blur) */}
            {annotations
              .filter(
                (a) =>
                  a.type === 'highlight' ||
                  a.type === 'redact' ||
                  a.type === 'blur'
              )
              .map((ann) => (
                <div
                  key={ann.id}
                  style={{
                    left: `${ann.x}%`,
                    top: `${ann.y}%`,
                    width: `${ann.w}%`,
                    height: `${ann.h}%`,
                  }}
                  className={`absolute pointer-events-none ${
                    ann.type === 'redact'
                      ? 'bg-slate-950 border border-slate-700 flex items-center justify-center'
                      : ann.type === 'blur'
                      ? 'backdrop-blur-md bg-slate-900/20 border border-slate-400/80 flex items-center justify-center'
                      : 'border-2 border-red-500 bg-red-500/10'
                  }`}
                >
                  {ann.type === 'redact' && (
                    <span className="text-[10px] font-mono font-bold text-slate-400 tracking-wider">
                      [REDACTED PII / SECRET]
                    </span>
                  )}
                  {ann.type === 'blur' && (
                    <span className="text-[10px] font-mono font-semibold text-white bg-slate-900/60 px-1.5 py-0.5 rounded">
                      BLURRED
                    </span>
                  )}
                  {ann.type === 'highlight' && ann.label && (
                    <span className="absolute -top-5 left-0 bg-red-600 text-white text-[10px] font-bold px-1.5 py-0.5 rounded-t whitespace-nowrap">
                      {ann.label}
                    </span>
                  )}
                </div>
              ))}

            {/* SVG Overlay for Arrows & Step Pins */}
            <svg
              viewBox="0 0 100 100"
              preserveAspectRatio="none"
              className="absolute inset-0 h-full w-full pointer-events-none"
            >
              <defs>
                <marker
                  id="poc-arrowhead"
                  markerWidth="6"
                  markerHeight="6"
                  refX="5"
                  refY="3"
                  orient="auto"
                >
                  <path d="M0,0 L6,3 L0,6 Z" fill="#dc2626" />
                </marker>
              </defs>
              {annotations
                .filter((a) => a.type === 'arrow')
                .map((ann) => (
                  <line
                    key={ann.id}
                    x1={ann.x}
                    y1={ann.y}
                    x2={ann.x2 ?? ann.x + 12}
                    y2={ann.y2 ?? ann.y + 8}
                    stroke="#dc2626"
                    strokeWidth="0.7"
                    markerEnd="url(#poc-arrowhead)"
                  />
                ))}
              {dragStart && dragCurrent && tool === 'arrow' && (
                <line
                  x1={dragStart.x}
                  y1={dragStart.y}
                  x2={dragCurrent.x}
                  y2={dragCurrent.y}
                  stroke="#dc2626"
                  strokeWidth="0.7"
                  strokeDasharray="1.5 1"
                  markerEnd="url(#poc-arrowhead)"
                />
              )}
            </svg>

            {/* Numbered Step Badges */}
            {annotations
              .filter((a) => a.type === 'step')
              .map((ann) => (
                <div
                  key={ann.id}
                  style={{
                    left: `${ann.x}%`,
                    top: `${ann.y}%`,
                  }}
                  className="absolute -translate-x-1/2 -translate-y-1/2 flex h-7 w-7 items-center justify-center rounded-full bg-red-600 border-2 border-white text-xs font-bold text-white shadow-md pointer-events-none font-mono"
                >
                  {ann.stepNumber ?? 1}
                </div>
              ))}

            {/* Active Drag Rectangle Preview */}
            {previewRect && (
              <div
                style={{
                  left: `${previewRect.x}%`,
                  top: `${previewRect.y}%`,
                  width: `${previewRect.w}%`,
                  height: `${previewRect.h}%`,
                }}
                className={`absolute pointer-events-none ${
                  tool === 'redact'
                    ? 'bg-slate-900/90 border border-slate-500'
                    : tool === 'blur'
                    ? 'backdrop-blur-md bg-sky-500/15 border border-sky-400'
                    : 'border-2 border-red-500 bg-red-500/15'
                }`}
              />
            )}
          </div>

          {/* Non-Destructive Layers Panel */}
          <div className="rounded-lg border border-slate-200 bg-slate-50 p-3 space-y-2">
            <div className="flex items-center justify-between text-xs">
              <span className="flex items-center gap-1.5 font-semibold text-slate-700">
                <Layers className="h-3.5 w-3.5 text-slate-500" />
                Editable Annotation Layers ({annotations.length})
              </span>
              <span className="text-[11px] text-slate-500">
                Non-destructive · Reopen anytime to edit or remove layers
              </span>
            </div>
            {annotations.length === 0 ? (
              <div className="text-xs text-slate-500">
                No markup layers added yet. Draw on the image or use a quick stamp button above.
              </div>
            ) : (
              <div className="flex flex-wrap gap-1.5">
                {annotations.map((ann, idx) => (
                  <div
                    key={ann.id}
                    className="flex items-center gap-2 rounded-md border border-slate-200 bg-white px-2.5 py-1 text-xs text-slate-800"
                  >
                    <span className="font-mono text-[11px] text-slate-400">
                      #{idx + 1}
                    </span>
                    <span className="font-semibold">
                      {TOOL_LABELS[ann.type]}
                    </span>
                    {ann.type === 'step' && (
                      <span className="font-mono text-red-700 font-bold">
                        Pin {ann.stepNumber}
                      </span>
                    )}
                    {ann.type === 'highlight' && ann.label && (
                      <span className="text-slate-500 truncate max-w-[120px]">
                        ({ann.label})
                      </span>
                    )}
                    <button
                      type="button"
                      onClick={() => handleRemoveLayer(ann.id)}
                      aria-label={`Remove layer ${idx + 1} (${TOOL_LABELS[ann.type]})`}
                      className="text-slate-400 hover:text-red-600"
                    >
                      <X className="h-3 w-3" />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Caption Editor */}
          <div>
            <label
              htmlFor="poc-caption-input"
              className="block text-xs font-semibold text-slate-700 mb-1"
            >
              PoC Figure Caption (Embedded in Word Report & Client Portal)
            </label>
            <input
              id="poc-caption-input"
              type="text"
              value={caption}
              onChange={(e) => setCaption(e.target.value)}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900"
            />
          </div>
        </div>

        <div className="flex items-center justify-end gap-3 border-t border-slate-200 bg-slate-50 px-6 py-4">
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-100"
          >
            Cancel
          </button>
          <button
            type="button"
            disabled={saving}
            onClick={handleNonDestructiveSave}
            className="flex items-center gap-1.5 rounded-lg bg-slate-900 px-4 py-2 text-xs font-semibold text-white hover:bg-slate-800 disabled:opacity-50"
          >
            <Check className="h-4 w-4" />
            {saving ? 'Rendering Layers...' : 'Save Non-Destructive PoC'}
          </button>
        </div>
      </div>
    </div>
  );
};
