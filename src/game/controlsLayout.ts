/**
 * Persistent Custom Touch Control Layout ("تخصيص الأزرار")
 * Stores drag-and-drop position offsets, scale (0.6-1.4), and opacity (0.3-1.0)
 * in localStorage with safe defaults and pure deterministic helpers.
 */

export type ControlId =
  | 'minimap'
  | 'joystick'
  | 'fireLeft'
  | 'fireRight'
  | 'ads'
  | 'reload'
  | 'jump'
  | 'crouch'
  | 'prone'
  | 'weaponWheel'
  | 'droneBtn'
  | 'vehicleBtn'
  | 'jetBtn'
  | 'steerWheel'
  | 'turnArrows'
  | 'lights'
  | 'horn'
  | 'gearShifter'
  | 'brakePedal'
  | 'gasPedal'
  | 'exitBtn';

export interface ControlTransform {
  dx: number;      // horizontal px offset from default anchor
  dy: number;      // vertical px offset from default anchor
  scale: number;   // 0.6 .. 1.4
  opacity: number; // 0.3 .. 1.0
}

export type ControlsLayoutMap = Record<ControlId, ControlTransform>;

export interface ControlMeta {
  id: ControlId;
  labelAr: string;
  group: 'foot' | 'driving';
  previewLeftPct: number;
  previewTopPct: number;
  sizePx: number;
}

export const CONTROL_META_LIST: ControlMeta[] = [
  // On-foot controls
  { id: 'minimap', labelAr: 'الخريطة المصغرة', group: 'foot', previewLeftPct: 10, previewTopPct: 18, sizePx: 66 },
  { id: 'fireLeft', labelAr: 'إطلاق يسار', group: 'foot', previewLeftPct: 10, previewTopPct: 56, sizePx: 46 },
  { id: 'joystick', labelAr: 'عصا الحركة', group: 'foot', previewLeftPct: 16, previewTopPct: 76, sizePx: 72 },
  { id: 'vehicleBtn', labelAr: 'زر المركبة', group: 'foot', previewLeftPct: 78, previewTopPct: 38, sizePx: 44 },
  { id: 'droneBtn', labelAr: 'زر الدرون', group: 'foot', previewLeftPct: 86, previewTopPct: 38, sizePx: 44 },
  { id: 'jetBtn', labelAr: 'زر الطائرة', group: 'foot', previewLeftPct: 94, previewTopPct: 38, sizePx: 44 },
  { id: 'ads', labelAr: 'تصويب', group: 'foot', previewLeftPct: 90, previewTopPct: 58, sizePx: 46 },
  { id: 'fireRight', labelAr: 'إطلاق رئيسي', group: 'foot', previewLeftPct: 79, previewTopPct: 71, sizePx: 62 },
  { id: 'jump', labelAr: 'قفز', group: 'foot', previewLeftPct: 91, previewTopPct: 72, sizePx: 42 },
  { id: 'crouch', labelAr: 'انحناء', group: 'foot', previewLeftPct: 82, previewTopPct: 88, sizePx: 40 },
  { id: 'prone', labelAr: 'انبطاح', group: 'foot', previewLeftPct: 91, previewTopPct: 86, sizePx: 40 },
  { id: 'weaponWheel', labelAr: 'عجلة السلاح', group: 'foot', previewLeftPct: 68, previewTopPct: 83, sizePx: 60 },
  { id: 'reload', labelAr: 'تعبئة', group: 'foot', previewLeftPct: 72, previewTopPct: 90, sizePx: 38 },

  // Driving cockpit controls (matches reference blueprint 10506402874873908334.jpg)
  { id: 'turnArrows', labelAr: 'أسهم الاتجاه', group: 'driving', previewLeftPct: 10, previewTopPct: 34, sizePx: 54 },
  { id: 'steerWheel', labelAr: 'عجلة القيادة', group: 'driving', previewLeftPct: 13, previewTopPct: 76, sizePx: 78 },
  { id: 'lights', labelAr: 'المصابيح', group: 'driving', previewLeftPct: 24, previewTopPct: 82, sizePx: 38 },
  { id: 'horn', labelAr: 'البوري', group: 'driving', previewLeftPct: 24, previewTopPct: 91, sizePx: 38 },
  { id: 'exitBtn', labelAr: 'ركوب / نزول', group: 'driving', previewLeftPct: 94, previewTopPct: 40, sizePx: 48 },
  { id: 'gearShifter', labelAr: 'ناقل الحركة', group: 'driving', previewLeftPct: 93, previewTopPct: 62, sizePx: 48 },
  { id: 'brakePedal', labelAr: 'فرامل', group: 'driving', previewLeftPct: 83, previewTopPct: 84, sizePx: 52 },
  { id: 'gasPedal', labelAr: 'وقود', group: 'driving', previewLeftPct: 93, previewTopPct: 82, sizePx: 56 },
];

export const DEFAULT_CONTROL_TRANSFORM: ControlTransform = {
  dx: 0,
  dy: 0,
  scale: 1,
  opacity: 1,
};

export function createDefaultControlsLayout(): ControlsLayoutMap {
  const out = {} as ControlsLayoutMap;
  for (const m of CONTROL_META_LIST) {
    out[m.id] = { ...DEFAULT_CONTROL_TRANSFORM };
  }
  return out;
}

const STORAGE_KEY = 'gedaref_controls_layout_v1';

export function clampControlTransform(t: Partial<ControlTransform>): ControlTransform {
  const dx = Number.isFinite(t.dx) ? Math.max(-260, Math.min(260, Number(t.dx))) : 0;
  const dy = Number.isFinite(t.dy) ? Math.max(-220, Math.min(220, Number(t.dy))) : 0;
  const scale = Number.isFinite(t.scale) ? Math.max(0.6, Math.min(1.4, Number(t.scale))) : 1;
  const opacity = Number.isFinite(t.opacity) ? Math.max(0.3, Math.min(1.0, Number(t.opacity))) : 1;
  return { dx, dy, scale, opacity };
}

export function loadControlsLayout(): ControlsLayoutMap {
  const base = createDefaultControlsLayout();
  if (typeof window === 'undefined' || !window.localStorage) return base;
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return base;
    const parsed = JSON.parse(raw) as Partial<Record<ControlId, Partial<ControlTransform>>>;
    for (const m of CONTROL_META_LIST) {
      if (parsed[m.id]) {
        base[m.id] = clampControlTransform(parsed[m.id]!);
      }
    }
  } catch {
    // Ignore corrupted storage
  }
  return base;
}

export function saveControlsLayout(layout: ControlsLayoutMap): void {
  if (typeof window === 'undefined' || !window.localStorage) return;
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(layout));
  } catch {
    // Ignore quota errors
  }
}

export function getControlStyle(layout: ControlsLayoutMap | undefined, id: ControlId): React.CSSProperties {
  const t = layout?.[id] ?? DEFAULT_CONTROL_TRANSFORM;
  return {
    transform: `translate(${Math.round(t.dx)}px, ${Math.round(t.dy)}px) scale(${t.scale.toFixed(2)})`,
    opacity: t.opacity,
  };
}

// =========================================================
// Persistent Steering Control Mode Selector
// =========================================================
export type ControlMode = 'wheel' | 'buttons' | 'tilt';
const CONTROL_MODE_KEY = 'gedaref_control_mode_v1';

export function loadControlMode(): ControlMode {
  if (typeof window === 'undefined' || !window.localStorage) return 'wheel';
  try {
    const raw = window.localStorage.getItem(CONTROL_MODE_KEY);
    if (raw === 'wheel' || raw === 'buttons' || raw === 'tilt') return raw;
  } catch {
    // ignore storage errors
  }
  return 'wheel';
}

export function saveControlMode(mode: ControlMode): void {
  if (typeof window === 'undefined' || !window.localStorage) return;
  try {
    window.localStorage.setItem(CONTROL_MODE_KEY, mode);
  } catch {
    // ignore quota errors
  }
}

// =========================================================
// Persistent Multi-Bus Audio Volumes
// =========================================================
export interface AudioVolumes {
  master: number;   // 0..1
  ambient: number;  // 0..1 (desert wind & siren bed — low by default!)
  sfx: number;      // 0..1 (weapons, explosions, UI, radio)
  vehicles: number; // 0..1 (engines, revving, tires, gravel, horn)
}

export const DEFAULT_AUDIO_VOLUMES: AudioVolumes = {
  master: 0.78,
  ambient: 0.16,
  sfx: 0.85,
  vehicles: 0.82,
};

const AUDIO_VOL_KEY = 'gedaref_audio_volumes_v1';

export function clampAudioVolumes(v: Partial<AudioVolumes>): AudioVolumes {
  const c = (n: unknown, fb: number) =>
    typeof n === 'number' && Number.isFinite(n) ? Math.max(0, Math.min(1, n)) : fb;
  return {
    master: c(v.master, DEFAULT_AUDIO_VOLUMES.master),
    ambient: c(v.ambient, DEFAULT_AUDIO_VOLUMES.ambient),
    sfx: c(v.sfx, DEFAULT_AUDIO_VOLUMES.sfx),
    vehicles: c(v.vehicles, DEFAULT_AUDIO_VOLUMES.vehicles),
  };
}

export function loadAudioVolumes(): AudioVolumes {
  if (typeof window === 'undefined' || !window.localStorage) return { ...DEFAULT_AUDIO_VOLUMES };
  try {
    const raw = window.localStorage.getItem(AUDIO_VOL_KEY);
    if (!raw) return { ...DEFAULT_AUDIO_VOLUMES };
    return clampAudioVolumes(JSON.parse(raw) as Partial<AudioVolumes>);
  } catch {
    return { ...DEFAULT_AUDIO_VOLUMES };
  }
}

export function saveAudioVolumes(vols: AudioVolumes): void {
  if (typeof window === 'undefined' || !window.localStorage) return;
  try {
    window.localStorage.setItem(AUDIO_VOL_KEY, JSON.stringify(clampAudioVolumes(vols)));
  } catch {
    // ignore quota errors
  }
}

// Type-only safe import avoidance for node:test execution
import type React from 'react';
