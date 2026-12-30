import { useEffect, useState } from 'react';

interface LoadingScreenProps {
  visible: boolean;
  progress: number;
  stageAr?: string;
  onComplete: () => void;
}

const ARABIC_TIPS = [
  'تلميح: استخدم المسيرات (الدرون) للاستطلاع وتحديد مواقع الارتكازات من مسافات بعيدة',
  'تلميح: اضغط زر الكاميرا للتبديل إلى قمرة القيادة الداخلية ثلاثية الأبعاد مع المرايا الحية',
  'تلميح: عند سرعة 130 كم/س على الطريق السريع استخدم الفرامل قبل المنعطفات الحادة والارتكازات',
  'تلميح: احذر من الذئاب والنمور والأسود داخل غابة الطلح خلف الواحة والجبل',
];

export function LoadingScreen({ visible, progress, onComplete }: LoadingScreenProps) {
  const [displayPct, setDisplayPct] = useState(0);
  const [tipIdx, setTipIdx] = useState(0);

  useEffect(() => {
    if (!visible) return;
    const tipTimer = window.setInterval(() => {
      setTipIdx((prev) => (prev + 1) % ARABIC_TIPS.length);
    }, 3000);
    return () => window.clearInterval(tipTimer);
  }, [visible]);

  useEffect(() => {
    if (!visible) return;
    let doneScheduled = false;
    const timer = window.setInterval(() => {
      setDisplayPct((prev) => {
        if (prev >= 100) {
          if (!doneScheduled) {
            doneScheduled = true;
            window.clearInterval(timer);
            window.setTimeout(onComplete, 180);
          }
          return 100;
        }
        // As soon as core essentials hit 50%, accelerate smoothly 60% -> 100% and open the game!
        const target = progress >= 50 ? 100 : Math.max(12, Math.min(50, progress));
        if (prev < target) {
          const step = progress >= 50 ? (prev < 60 ? Math.max(4, 60 - prev) : 7) : 2;
          return Math.min(target, prev + step);
        }
        return prev;
      });
    }, 38);
    return () => window.clearInterval(timer);
  }, [visible, progress, onComplete]);

  if (!visible) return null;

  return (
    <div
      dir="rtl"
      data-testid="loading-screen"
      className="fixed inset-0 z-50 flex flex-col justify-end overflow-hidden bg-[#120d08] text-[#fff5e2]"
    >
      {/* Full-bleed golden-hour cover art (cleanly cropped away from pre-baked bottom bar) */}
      <img
        src="./assets/aistudio/1798556597587_cd51767d.jpg"
        alt="جدارف: ساعة الصفر"
        className="pointer-events-none absolute inset-0 h-full w-full object-cover object-[50%_28%]"
      />
      {/* Completely opaque footer cover mask so ZERO pre-baked 74% bar or static text can EVER show through */}
      <div className="pointer-events-none absolute inset-x-0 bottom-0 h-[150px] bg-gradient-to-t from-[#110c07] via-[#110c07] to-transparent" />
      <div className="pointer-events-none absolute inset-x-0 bottom-0 h-[126px] bg-[#110c07]" />

      {/* SINGLE Dynamic Glowing Amber Progress Bar (0% -> 100%) */}
      <div className="relative z-10 flex w-full flex-col items-center gap-2.5 px-6 pb-6 sm:pb-8">
        <div
          role="progressbar"
          aria-valuenow={displayPct}
          aria-valuemin={0}
          aria-valuemax={100}
          className="relative h-3 w-full max-w-[680px] overflow-hidden rounded-full border border-[#d9b272]/55 bg-[#1b140c] shadow-[0_0_24px_rgba(0,0,0,0.7)]"
        >
          <div
            className="h-full rounded-full bg-gradient-to-l from-[#fef08a] via-[#f59e0b] to-[#92400e] shadow-[0_0_18px_rgba(251,191,36,0.9)] transition-all duration-100"
            style={{ width: `${Math.min(100, displayPct)}%` }}
          />
          <div
            className="absolute top-1/2 h-4 w-4 -translate-y-1/2 rounded-full bg-[#fef9c3] blur-[3px] transition-all duration-100"
            style={{ right: `calc(${Math.min(98, displayPct)}% - 8px)` }}
          />
        </div>

        <div className="hud-stroke text-center text-sm font-black tracking-wide text-[#fff8e7] sm:text-base tabular-nums">
          {`جاري تحميل اللعبة... (${displayPct}%)`}
        </div>

        <div className="hud-stroke max-w-2xl text-center text-[11px] font-bold text-[#fbbf24] sm:text-xs">
          {ARABIC_TIPS[tipIdx]}
        </div>
      </div>

      {/* Clean corner version & spinner */}
      <div className="pointer-events-none fixed bottom-3 left-4 z-10 text-[10px] font-semibold text-[#e5d9c5]/75">
        v2.0 · محسن للأجهزة المحمولة
      </div>
      <div className="pointer-events-none fixed bottom-3 right-4 z-10 flex items-center gap-2 text-[10px] font-semibold text-[#e5d9c5]/80">
        <span>© جدارف ساعة الصفر</span>
        <span className="inline-block h-4 w-4 animate-spin rounded-full border-2 border-[#fbbf24]/25 border-t-[#fbbf24]" />
      </div>
    </div>
  );
}
