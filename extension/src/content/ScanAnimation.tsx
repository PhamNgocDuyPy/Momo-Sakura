import { motion, useReducedMotion } from "framer-motion";
import type { ScanStep } from "../shared/types";
import ShieldIcon from "./ShieldIcon";
// Adapted from web/src/components/guardian/ScanAnimation.tsx (not imported, to avoid a second React).
const BLIPS = [
  { top: "18%", left: "62%", delay: 0.35 },
  { top: "34%", left: "20%", delay: 1.6 },
  { top: "70%", left: "72%", delay: 0.9 },
  { top: "78%", left: "30%", delay: 2.0 },
  { top: "50%", left: "84%", delay: 1.2 },
];
const SIZE = 176;
const SWEEP_SECONDS = 2.2;
export type ScanPhase = "scanning" | "stage2";
export interface ScreenshotProgress {
  step: ScanStep;
  /** OCR progress 0-100 while `step` is "read". */
  percent?: number;
}
const TEXT_STEPS = [
  "Đọc nội dung cần kiểm tra",
  "Kiểm tra liên kết, mã QR và dấu hiệu nhanh",
  "Phân tích kịch bản lừa đảo",
] as const;
export const SCREENSHOT_STEPS = ["Chụp màn hình", "Đọc chữ / mã QR", "Kiểm tra"] as const;
const STEP_INDEX: Record<ScanStep, number> = { capture: 0, read: 1, check: 2 };
function stepState(index: number, active: number): "done" | "active" | "todo" {
  if (index < active) return "done";
  return index === active ? "active" : "todo";
}
function headline(phase: ScanPhase, charCount?: number, shot?: ScreenshotProgress): string {
  if (phase === "stage2") return "Đang phân tích sâu hơn…";
  if (shot?.step === "capture") return "Đang chụp màn hình…";
  if (shot?.step === "read") {
    return typeof shot.percent === "number" && shot.percent > 0
      ? `Đang đọc chữ và mã QR… ${shot.percent}%`
      : "Đang đọc chữ và mã QR…";
  }
  if (shot) return "Đang kiểm tra nội dung…";
  return typeof charCount === "number" && charCount > 0 ? `Đang quét nội dung… (${charCount} ký tự)` : "Đang quét nội dung…";
}
interface Props {
  phase: ScanPhase;
  charCount?: number;
  /** Set for the screenshot scan: shows "Chụp màn hình → Đọc chữ / mã QR → Kiểm tra". */
  screenshot?: ScreenshotProgress;
}
export default function ScanAnimation({ phase, charCount, screenshot }: Props) {
  const reduced = useReducedMotion();
  const steps: readonly string[] = screenshot ? SCREENSHOT_STEPS : TEXT_STEPS;
  const active = screenshot ? (phase === "stage2" ? 2 : STEP_INDEX[screenshot.step]) : phase === "scanning" ? 1 : 2;
  const percent = screenshot?.step === "read" && phase === "scanning" ? screenshot.percent : undefined;
  return (
    <div role="status" aria-live="polite" data-testid="scan-animation" data-reduced-motion={reduced ? "true" : "false"} className="flex flex-col items-center gap-4 py-2">
      <div className="relative" style={{ width: SIZE, height: SIZE }}>
        <div
          className="absolute inset-0 rounded-full border border-momo-ring bg-slate-900"
          style={{
            backgroundImage:
              "repeating-radial-gradient(circle at center, transparent 0 21px, rgba(244,114,182,0.28) 21px 22px)," +
              "linear-gradient(rgba(244,114,182,0.2),rgba(244,114,182,0.2)) center/1px 100% no-repeat," +
              "linear-gradient(rgba(244,114,182,0.2),rgba(244,114,182,0.2)) center/100% 1px no-repeat",
          }}
        />
        {!reduced &&
          [0, 1].map((i) => (
            <motion.div
              key={i}
              className="absolute inset-0 rounded-full border-2 border-momo-ring"
              initial={{ scale: 0.35, opacity: 0.7 }}
              animate={{ scale: 1.2, opacity: 0 }}
              transition={{ duration: 2, repeat: Infinity, ease: "easeOut", delay: i }}
            />
          ))}
        {/* Reduced motion: a fixed sweep wedge instead of a rotating one. */}
        <motion.div
          data-testid="scan-sweep"
          className="absolute inset-0 rounded-full"
          style={{
            background:
              "conic-gradient(from 0deg, rgba(236,72,153,0) 0deg, rgba(236,72,153,0.05) 200deg, rgba(244,114,182,0.55) 330deg, rgba(255,255,255,0.9) 359deg, rgba(236,72,153,0) 360deg)",
            WebkitMask: "radial-gradient(circle, transparent 0 16px, #000 17px)",
            mask: "radial-gradient(circle, transparent 0 16px, #000 17px)",
          }}
          animate={reduced ? undefined : { rotate: 360 }}
          transition={{ duration: SWEEP_SECONDS, repeat: Infinity, ease: "linear" }}
        />
        {BLIPS.map((b, i) =>
          reduced ? (
            <span key={i} className="absolute h-2 w-2 rounded-full bg-pink-300" style={{ top: b.top, left: b.left, opacity: i % 2 ? 0.45 : 0.9 }} />
          ) : (
            <motion.span
              key={i}
              className="absolute h-2 w-2 rounded-full bg-pink-300 shadow-[0_0_8px_2px_rgba(244,114,182,0.9)]"
              style={{ top: b.top, left: b.left }}
              initial={{ opacity: 0, scale: 0.4 }}
              animate={{ opacity: [0, 1, 0], scale: [0.4, 1.3, 0.6] }}
              transition={{ duration: SWEEP_SECONDS, repeat: Infinity, delay: b.delay, times: [0, 0.1, 1] }}
            />
          ),
        )}
        <motion.div
          className="absolute left-1/2 top-1/2 flex h-16 w-16 -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full bg-slate-900/90 text-pink-300 ring-2 ring-momo-ring"
          animate={
            reduced
              ? undefined
              : {
                  scale: [1, 1.08, 1],
                  boxShadow: [
                    "0 0 8px 0 rgba(244,114,182,0.5)",
                    "0 0 26px 6px rgba(244,114,182,0.85)",
                    "0 0 8px 0 rgba(244,114,182,0.5)",
                  ],
                }
          }
          transition={{ duration: 1.4, repeat: Infinity, ease: "easeInOut" }}
        >
          <ShieldIcon className="h-9 w-9" />
        </motion.div>
      </div>
      <motion.p
        key={`${phase}-${screenshot?.step ?? ""}`}
        data-testid="scan-headline"
        className="text-center text-base font-semibold text-slate-900"
        initial={reduced ? false : { opacity: 0, y: 4 }}
        animate={{ opacity: 1, y: 0 }}
      >
        {headline(phase, charCount, screenshot)}
      </motion.p>
      {typeof percent === "number" && (
        <div
          role="progressbar"
          aria-label="Tiến trình đọc ảnh"
          aria-valuemin={0}
          aria-valuemax={100}
          aria-valuenow={percent}
          data-testid="ocr-progress"
          className="h-2 w-full max-w-xs overflow-hidden rounded-full bg-slate-200"
        >
          <div className="h-full rounded-full bg-momo" style={{ width: `${percent}%` }} />
        </div>
      )}
      <ol className="w-full max-w-xs space-y-2 text-base" data-testid="scan-steps">
        {steps.map((label, i) => {
          const s = stepState(i, active);
          return (
            <li key={label} data-step-state={s} className="flex items-center gap-3">
              <span
                className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-xs font-bold ${
                  s === "done"
                    ? "bg-momo text-white"
                    : s === "active"
                      ? "border-2 border-momo text-momo"
                      : "border border-slate-300 text-slate-500"
                }`}
              >
                {s === "done" ? (
                  "✓"
                ) : s === "active" ? (
                  <motion.span
                    className="h-2 w-2 rounded-full bg-momo"
                    animate={reduced ? undefined : { opacity: [1, 0.2, 1] }}
                    transition={{ duration: 0.9, repeat: Infinity }}
                  />
                ) : (
                  i + 1
                )}
              </span>
              <span className={s === "todo" ? "text-slate-500" : s === "active" ? "font-semibold text-slate-900" : "text-slate-700"}>
                {label}
              </span>
            </li>
          );
        })}
      </ol>
    </div>
  );
}