import React from 'react';
import { CarFront, Crosshair, Hand, Shield, Users, X } from 'lucide-react';

export type SquadOrderId =
  | 'follow'
  | 'guard'
  | 'hold'
  | 'attack'
  | 'board_with_me'
  | 'convoy_follow'
  | 'dismount';

interface SquadCommandMenuProps {
  open: boolean;
  squadCount: number;
  activeOrder: SquadOrderId;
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
  onSelectOrder,
  onClose,
}) => {
  if (!open) return null;

  return (
    <div dir="rtl" className="fixed inset-x-0 bottom-28 z-40 flex justify-center px-3 sm:bottom-24">
      <div className="w-full max-w-md overflow-hidden rounded-xl border-2 border-amber-400/50 bg-[#1f241c]/95 shadow-2xl">
        <div className="flex items-center justify-between border-b border-amber-400/25 bg-[#2a3026] px-3.5 py-2 text-amber-100">
          <div className="flex items-center gap-2 text-sm font-extrabold">
            <Users className="h-4 w-4 text-cyan-300" />
            <span>أوامر الفصيل ({squadCount})</span>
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
        <div className="grid grid-cols-2 gap-2 p-3">
          {ORDER_ITEMS.map((item) => {
            const active = activeOrder === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => onSelectOrder(item.id)}
                className={`flex items-center gap-2 rounded-lg border px-3 py-2 text-xs font-extrabold transition active:scale-95 ${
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
