import { useEffect, useRef } from "react";
import { animate, motion, useMotionValue, useTransform } from "framer-motion";
import { BUBBLE_SIZE, isTap, loadPosition, savePosition, snapToEdge, type Point } from "./bubblePosition";
import ShieldIcon from "./ShieldIcon";
function viewport() {
  return { width: window.innerWidth, height: window.innerHeight };
}
const SPRING = { type: "spring", stiffness: 400, damping: 32 } as const;
/** Width of the small buttons under (or above) the bubble. */
export const AUTO_PILL_WIDTH = 156;
const PILL_HEIGHT = 32;
/** Gap between pills; with a 32px pill it leaves each one a 44px touch target. */
const PILL_GAP = 12;
const STACK_GAP = 8;
const STACK_HEIGHT = PILL_HEIGHT * 2 + PILL_GAP;
interface BubbleProps {
  onTap: () => void;
  /** Starts the screenshot scan ("Quét ảnh màn hình"). */
  onScan?: () => void;
  /** Current state of "Tự động bảo vệ" for this site. */
  autoProtect?: boolean;
  onToggleAutoProtect?: () => void;
}
const PILL =
  "pointer-events-auto relative flex h-8 w-full cursor-pointer select-none items-center justify-center rounded-full border px-3 text-xs font-semibold shadow-md before:absolute before:-inset-x-1 before:-inset-y-[6px] before:content-['']";
/** Draggable floating bubble. Snaps to the left/right edge and remembers its position. */
export default function Bubble({ onTap, onScan, autoProtect = false, onToggleAutoProtect }: BubbleProps) {
  const start = useRef<Point | null>(null);
  const initial = snapToEdge({ x: viewport().width, y: viewport().height * 0.6 }, viewport());
  const x = useMotionValue(initial.x);
  const y = useMotionValue(initial.y);
  // The small buttons sit on the bubble's inner edge so they stay on screen, below the bubble or
  // above it when there is no room below.
  const stackX = useTransform(x, (v) => (v + BUBBLE_SIZE / 2 < viewport().width / 2 ? v : v + BUBBLE_SIZE - AUTO_PILL_WIDTH));
  const stackY = useTransform(y, (v) =>
    v + BUBBLE_SIZE + STACK_GAP + STACK_HEIGHT > viewport().height ? v - STACK_GAP - STACK_HEIGHT : v + BUBBLE_SIZE + STACK_GAP,
  );
  useEffect(() => {
    let cancelled = false;
    void loadPosition().then((saved) => {
      if (cancelled || !saved) return;
      const snapped = snapToEdge(saved, viewport());
      x.set(snapped.x);
      y.set(snapped.y);
    });
    const onResize = () => {
      const snapped = snapToEdge({ x: x.get(), y: y.get() }, viewport());
      x.set(snapped.x);
      y.set(snapped.y);
    };
    window.addEventListener("resize", onResize);
    return () => {
      cancelled = true;
      window.removeEventListener("resize", onResize);
    };
  }, [x, y]);
  return (
    <>
      <motion.button
        type="button"
        aria-label="Kiểm tra bằng MoMo Guardian"
        title="Kiểm tra bằng MoMo Guardian (Alt+G)"
        data-testid="guardian-bubble"
        className="pointer-events-auto fixed left-0 top-0 flex cursor-pointer touch-none select-none items-center justify-center rounded-full bg-gradient-to-br from-momo-ring to-momo text-white shadow-lg shadow-momo/40"
        style={{ x, y, width: BUBBLE_SIZE, height: BUBBLE_SIZE }}
        drag
        dragMomentum={false}
        dragElastic={0}
        whileTap={{ scale: 0.92 }}
        // Keep the page's text selection alive when the bubble is pressed.
        onMouseDown={(e) => e.preventDefault()}
        onPointerDown={(e) => {
          start.current = { x: e.clientX, y: e.clientY };
        }}
        onPointerUp={(e) => {
          const s = start.current;
          start.current = null;
          if (s && isTap(s, { x: e.clientX, y: e.clientY })) onTap();
        }}
        onKeyDown={(e) => {
          if (e.key === "Enter" || e.key === " ") {
            e.preventDefault();
            onTap();
          }
        }}
        onDragEnd={() => {
          const snapped = snapToEdge({ x: x.get(), y: y.get() }, viewport());
          void savePosition(snapped);
          void animate(x, snapped.x, SPRING);
          void animate(y, snapped.y, SPRING);
        }}
      >
        <ShieldIcon className="h-8 w-8" />
      </motion.button>
      {(onScan || onToggleAutoProtect) && (
        <motion.div
          className="pointer-events-none fixed left-0 top-0 flex flex-col"
          style={{ x: stackX, y: stackY, width: AUTO_PILL_WIDTH, gap: PILL_GAP }}
        >
          {onScan && (
            <button
              type="button"
              data-testid="guardian-scan-button"
              title="Chụp phần màn hình đang hiển thị và đọc chữ, mã QR ngay trên máy (Alt+Shift+G)"
              className={`${PILL} border-momo bg-white text-momo hover:bg-momo-tint`}
              onMouseDown={(e) => e.preventDefault()}
              onClick={onScan}
            >
              Quét ảnh màn hình
            </button>
          )}
          {onToggleAutoProtect && (
            <button
              type="button"
              role="switch"
              aria-checked={autoProtect}
              data-testid="guardian-auto-toggle"
              title={autoProtect ? "Tự động bảo vệ đang bật trên trang này. Bấm để tắt." : "Bật Tự động bảo vệ cho trang này"}
              className={`${PILL} ${
                autoProtect ? "border-amber-400 bg-amber-100 text-caution-text" : "border-slate-300 bg-white text-ink-muted"
              }`}
              onMouseDown={(e) => e.preventDefault()}
              onClick={onToggleAutoProtect}
            >
              Tự động: {autoProtect ? "Bật" : "Tắt"}
            </button>
          )}
        </motion.div>
      )}
    </>
  );
}
