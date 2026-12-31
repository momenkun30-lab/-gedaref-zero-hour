import React from 'react';
import { CarFront, Check, Crosshair, Hand, Shield, Users, X } from 'lucide-react';

export type SquadOrderId =
  | 'follow'
  | 'guard'
  | 'hold'
  | 'attack'
  | 'board_with_me'
  | 'convoy_follow'
  | 'dismount';

export interface SquadMemberRosterItem {
  id: string;
  nameAr: string;
  roleAr: string;
  selected: boolean;
  alive: boolean;
  inVehicle: boolean;
}

interface SquadCommandMenuProps {
  open: boolean;
  squadCount: number;
  activeOrder: SquadOrderId;
  members?: SquadMemberRosterItem[];
  onToggleMember?: (id: string) => void;
  onToggleAll?: (selected: boolean) => void;
  onSelectOrder: (order: SquadOrderId) => void;
  onClose: () => void;
}

const ORDER_ITEMS: Array<{ id: SquadOrderId; label: string; icon: React.ReactNode; tone: string }> = [
  { id: 'follow', label: 'اتبعني', icon: <Users className="h-4 w-4" />, tone: 'border-cyan-400/50 bg-cyan-950/80 text-cyan-100' },
  { id: 'guard', label: 'احمِ هذه المنطقة', icon: <Shield className="h-4 w-4" />, tone: 'border-emerald-400/50 bg-emerald-950/80 text-emerald-100' },
  { id: 'hold', label: 'توقف وانتظر', icon: <Hand className="h-4 w-4" />, tone: 'border-amber-400/50 bg-amber-950/80 text-amber-100' },
  { id: 'attack', label: 'هاجم الهدف', icon: <Crosshair className="h-4 w-4" />, tone: 'border-red-400/50 bg-red-950/80 text-red-100' },
  { id: 'board_with_me', label: 'اركبوا معي', icon: <CarFront className="h-4 w-4" />, tone: 'border-sky-400/50 bg-sky-950/80 text-sky-100' },
  { id: 'convoy_follow', label: 'اتبعوني بالمركبات', icon: <CarFront className="h-4 w-4" />, tone: 'border-indigo-400/50 bg-indigo-950/80 text-indigo-100' },
  { id: 'dismount', label: 'انزلوا', icon: <Users className="h-4 w-4" />, tone: 'border-stone-400/50 bg-stone-900/90 text-stone-100' },
];

export const SquadCommandMenu: React.FC<SquadCommandMenuProps> = ({
  open,
  squadCount,
  activeOrder,
  members = [],
  onToggleMember,
  onToggleAll,
  onSelectOrder,
  onClose,
}) => {
  if (!open) return null;

  const aliveMembers = members.filter((m) => m.alive);
  const selectedCount = aliveMembers.filter((m) => m.selected).length;
  const allSelected = aliveMembers.length > 0 && selectedCount === aliveMembers.length;

  return (
    <div dir="rtl" data-testid="squad-command-menu" className="fixed inset-x-0 bottom-6 z-40 flex justify-center px-3 sm:bottom-16">
      <div className="w-full max-w-md overflow-hidden rounded-xl border-2 border-amber-400/55 bg-[#1b2019]/96 shadow-2xl">
        <div className="flex items-center justify-between border-b border-amber-400/25 bg-[#2a3026] px-3.5 py-2 text-amber-100">
          <div className="flex items-center gap-2 text-sm font-extrabold">
            <Users className="h-4 w-4 text-cyan-300" />
            <span>قيادة الكتيبة ({selectedCount}/{squadCount})</span>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded border border-stone-500 bg-stone-800 p-1 text-stone-200 hover:bg-stone-700"
            aria-label="إغلاق"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Selectable Soldier Roster */}
        {aliveMembers.length > 0 && (
          <div className="border-b border-amber-400/20 bg-black/25 px-3 py-2">
            <div className="mb-1.5 flex items-center justify-between text-[11px] font-bold text-amber-200/90">
              <span>اختر الجنود للانضمام والركوب معك</span>
              <button
                type="button"
                data-testid="squad-toggle-all-btn"
                onClick={() => onToggleAll?.(!allSelected)}
                className="rounded border border-amber-400/40 bg-amber-950/60 px-2 py-0.5 text-[10px] font-extrabold text-amber-200 hover:bg-amber-900/70"
              >
                {allSelected ? 'إلغاء الكل' : 'تحديد الكل'}
              </button>
            </div>
            <div className="grid grid-cols-2 gap-1.5">
              {aliveMembers.map((m) => (
                <button
                  key={m.id}
                  type="button"
                  data-testid={`squad-member-${m.id}`}
                  onClick={() => onToggleMember?.(m.id)}
                  className={`flex items-center justify-between rounded-lg border px-2 py-1 text-right text-[11px] font-bold transition active:scale-95 ${
                    m.selected
                      ? 'border-emerald-400/70 bg-emerald-950/70 text-emerald-100'
                      : 'border-white/15 bg-white/5 text-stone-300'
                  }`}
                >
                  <div className="min-w-0 truncate">
                    <div className="truncate font-extrabold">{m.nameAr}</div>
                    <div className="truncate text-[9px] opacity-75">
                      {m.roleAr} {m.inVehicle ? '· داخل المركبة' : ''}
                    </div>
                  </div>
                  <span
                    className={`mr-1.5 flex h-4 w-4 shrink-0 items-center justify-center rounded border ${
                      m.selected ? 'border-emerald-300 bg-emerald-500 text-slate-950' : 'border-stone-500 bg-black/40'
                    }`}
                  >
                    {m.selected && <Check className="h-3 w-3 stroke-[3]" />}
                  </span>
                </button>
              ))}
            </div>
          </div>
        )}

        <div className="grid grid-cols-2 gap-1.5 p-2.5">
          {ORDER_ITEMS.map((item) => {
            const active = activeOrder === item.id;
            return (
              <button
                key={item.id}
                type="button"
                data-testid={`squad-order-${item.id}`}
                onClick={() => onSelectOrder(item.id)}
                className={`flex items-center gap-2 rounded-lg border px-2.5 py-1.5 text-xs font-extrabold transition active:scale-95 ${
                  item.tone
                } ${active ? 'ring-2 ring-amber-300' : ''} ${
                  item.id === 'dismount' ? 'col-span-2 justify-center' : ''
                }`}
              >
                {item.icon}
                <span>{item.label}</span>
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
};
