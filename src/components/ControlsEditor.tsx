import React, { useRef, useState } from 'react';
import { RotateCcw, Save, SlidersHorizontal, X } from 'lucide-react';
import {
  CONTROL_META_LIST,
  clampControlTransform,
  type ControlId,
  type ControlsLayoutMap,
  createDefaultControlsLayout,
} from '../game/controlsLayout';

interface ControlsEditorProps {
  open: boolean;
  initialLayout: ControlsLayoutMap;
  onSave: (layout: ControlsLayoutMap) => void;
  onClose: () => void;
}

export function ControlsEditor({ open, initialLayout, onSave, onClose }: ControlsEditorProps) {
  const [tab, setTab] = useState<'driving' | 'foot'>('driving');
  const [draft, setDraft] = useState<ControlsLayoutMap>(() => ({ ...initialLayout }));
  const [selectedId, setSelectedId] = useState<ControlId>('steerWheel');
  const dragRef = useRef<{ id: ControlId; startX: number; startY: number; origDx: number; origDy: number } | null>(null);

  if (!open) return null;

  const visibleItems = CONTROL_META_LIST.filter((m) => m.group === tab);
  const selected = draft[selectedId] ?? { dx: 0, dy: 0, scale: 1, opacity: 1 };
  const selectedMeta = CONTROL_META_LIST.find((m) => m.id === selectedId);

  const handlePointerDown = (e: React.PointerEvent<HTMLButtonElement>, id: ControlId) => {
    e.preventDefault();
    e.stopPropagation();
    e.currentTarget.setPointerCapture(e.pointerId);
    setSelectedId(id);
    const cur = draft[id];
    dragRef.current = { id, startX: e.clientX, startY: e.clientY, origDx: cur.dx, origDy: cur.dy };
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLButtonElement>) => {
    const d = dragRef.current;
    if (!d) return;
    e.preventDefault();
    const dx = d.origDx + (e.clientX - d.startX);
    const dy = d.origDy + (e.clientY - d.startY);
    setDraft((prev) => ({
      ...prev,
      [d.id]: clampControlTransform({ ...prev[d.id], dx, dy }),
    }));
  };

  const handlePointerUp = () => {
    dragRef.current = null;
  };

  const updateSelected = (patch: Partial<{ scale: number; opacity: number }>) => {
    setDraft((prev) => ({
      ...prev,
      [selectedId]: clampControlTransform({ ...prev[selectedId], ...patch }),
    }));
  };

  const handleReset = () => {
    setDraft(createDefaultControlsLayout());
  };

  return (
    <div
      dir="rtl"
      data-testid="controls-editor"
      className="fixed inset-0 z-50 flex flex-col justify-between bg-[#0e100f]/94 p-3 text-[#f5efe6] sm:p-5"
    >
      {/* Header Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#d9b272]/35 bg-[#191d1a]/95 px-4 py-2.5">
        <div className="flex items-center gap-2">
          <SlidersHorizontal className="h-5 w-5 text-[#f5d287]" />
          <h2 className="text-base font-black text-[#fff5e2] sm:text-lg">تخصيص الأزرار</h2>
        </div>

        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => {
              setTab('driving');
              setSelectedId('steerWheel');
            }}
            className={`rounded-lg px-3 py-1.5 text-xs font-black ${
              tab === 'driving' ? 'bg-[#e5b869] text-[#14100c]' : 'bg-white/10 text-[#e0d3be]'
            }`}
          >
            القيادة
          </button>
          <button
            type="button"
            onClick={() => {
              setTab('foot');
              setSelectedId('joystick');
            }}
            className={`rounded-lg px-3 py-1.5 text-xs font-black ${
              tab === 'foot' ? 'bg-[#e5b869] text-[#14100c]' : 'bg-white/10 text-[#e0d3be]'
            }`}
          >
            المشاة
          </button>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={handleReset}
            className="flex items-center gap-1 rounded-lg bg-white/10 px-3 py-1.5 text-xs font-bold text-[#fde68a] hover:bg-white/20"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            إعادة ضبط
          </button>
          <button
            type="button"
            onClick={onClose}
            className="flex items-center gap-1 rounded-lg bg-rose-900/60 px-3 py-1.5 text-xs font-bold text-rose-100 hover:bg-rose-800"
          >
            <X className="h-3.5 w-3.5" />
            إلغاء
          </button>
          <button
            type="button"
            onClick={() => onSave(draft)}
            className="flex items-center gap-1 rounded-lg bg-[#22c5a6] px-4 py-1.5 text-xs font-black text-[#061814] hover:bg-[#34d399]"
          >
            <Save className="h-3.5 w-3.5" />
            حفظ
          </button>
        </div>
      </div>

      {/* Interactive Drag-and-Drop Canvas */}
      <div
        dir="ltr"
        className="relative my-3 flex-1 overflow-hidden rounded-2xl border-2 border-dashed border-[#d9b272]/40 bg-[#141816]"
      >
        <div className="pointer-events-none absolute inset-0 flex items-center justify-center text-xs font-bold text-white/25">
          اسحب أي زر لتغيير مكانه ثم اضغط حفظ
        </div>
        {visibleItems.map((meta) => {
          const t = draft[meta.id];
          const isSel = meta.id === selectedId;
          return (
            <button
              key={meta.id}
              type="button"
              onPointerDown={(e) => handlePointerDown(e, meta.id)}
              onPointerMove={handlePointerMove}
              onPointerUp={handlePointerUp}
              onPointerCancel={handlePointerUp}
              style={{
                left: `${meta.previewLeftPct}%`,
                top: `${meta.previewTopPct}%`,
                width: `${meta.sizePx}px`,
                height: `${meta.sizePx}px`,
                transform: `translate(calc(-50% + ${Math.round(t.dx)}px), calc(-50% + ${Math.round(t.dy)}px)) scale(${t.scale.toFixed(2)})`,
                opacity: t.opacity,
                touchAction: 'none',
              }}
              className={`absolute flex cursor-grab items-center justify-center rounded-full border-2 p-1 text-center text-[10px] font-black leading-tight active:cursor-grabbing ${
                isSel
                  ? 'border-[#38bdf8] bg-[#0ea5e9]/45 text-white shadow-[0_0_20px_rgba(56,189,248,0.65)]'
                  : 'border-white/55 bg-slate-900/70 text-white/90'
              }`}
            >
              {meta.labelAr}
            </button>
          );
        })}
      </div>

      {/* Selected Control Scale & Opacity Sliders */}
      <div className="flex flex-wrap items-center justify-center gap-6 rounded-xl border border-[#d9b272]/35 bg-[#191d1a]/95 px-5 py-3">
        <div className="text-xs font-black text-[#f5d287]">
          الزر المحدد: {selectedMeta?.labelAr ?? selectedId}
        </div>
        <label className="flex items-center gap-2 text-xs font-bold">
          <span>الحجم ({Math.round(selected.scale * 100)}%)</span>
          <input
            type="range"
            min={0.6}
            max={1.4}
            step={0.05}
            value={selected.scale}
            onChange={(e) => updateSelected({ scale: Number(e.target.value) })}
            className="w-32 accent-[#22c5a6]"
          />
        </label>
        <label className="flex items-center gap-2 text-xs font-bold">
          <span>الشفافية ({Math.round(selected.opacity * 100)}%)</span>
          <input
            type="range"
            min={0.3}
            max={1.0}
            step={0.05}
            value={selected.opacity}
            onChange={(e) => updateSelected({ opacity: Number(e.target.value) })}
            className="w-32 accent-[#f5d287]"
          />
        </label>
      </div>
    </div>
  );
}
