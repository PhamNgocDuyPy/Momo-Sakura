import { useEffect, useRef, type RefObject } from "react";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import ErrorPanel from "./ErrorPanel";
import ReadSummary, { type ReadInfo } from "./ReadSummary";
import ResultPanel from "./ResultPanel";
import ScanAnimation, { type ScreenshotProgress } from "./ScanAnimation";
import ShieldIcon from "./ShieldIcon";
import Stage2Banner from "./Stage2Banner";
import type { CheckState } from "./state";

interface Props {
  state: CheckState;
  webUrl: string;
  onClose: () => void;
  onRetry?: () => void;
  /** What the last capture read; shown while scanning and on the result. */
  read?: ReadInfo | null;
  /** Set while a screenshot scan runs: shows the capture / read / check steps. */
  scan?: ScreenshotProgress | null;
}

const FOCUSABLE = 'a[href], button:not([disabled]), input:not([disabled]), select, textarea, [tabindex]:not([tabindex="-1"])';

/**
 * Keeps keyboard focus inside the dialog while it is open (Tab / Shift+Tab wrap around), moves focus
 * into it on open and gives it back to the page element that had it on close.
 */
function useFocusTrap(open: boolean, ref: RefObject<HTMLElement | null>): void {
  useEffect(() => {
    const dialog = ref.current;
    if (!open || !dialog) return;
    const root = dialog.getRootNode() as Document | ShadowRoot;
    const previous = document.activeElement as HTMLElement | null;
    dialog.focus({ preventScroll: true });
    const onKeyDown = (e: KeyboardEvent): void => {
      if (e.key !== "Tab") return;
      const items = Array.from(dialog.querySelectorAll<HTMLElement>(FOCUSABLE));
      e.preventDefault();
      if (items.length === 0) {
        dialog.focus();
        return;
      }
      const active = root.activeElement;
      const index = active ? items.indexOf(active as HTMLElement) : -1;
      const next = e.shiftKey ? (index <= 0 ? items.length - 1 : index - 1) : index === -1 || index === items.length - 1 ? 0 : index + 1;
      items[next]?.focus();
    };
    window.addEventListener("keydown", onKeyDown, true);
    return () => {
      window.removeEventListener("keydown", onKeyDown, true);
      previous?.focus?.({ preventScroll: true });
    };
  }, [open, ref]);
}

/** Dim backdrop + scan animation / result card over the page. Esc and backdrop click close it. */
export default function Overlay({ state, webUrl, onClose, onRetry, read, scan }: Props) {
  const open = state.phase !== "idle";
  const reduced = useReducedMotion();
  const dialogRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent): void => {
      if (e.key === "Escape") {
        e.stopPropagation();
        onClose();
      }
    };
    window.addEventListener("keydown", onKey, true);
    return () => window.removeEventListener("keydown", onKey, true);
  }, [open, onClose]);

  useFocusTrap(open, dialogRef);

  const scanning = state.phase === "scanning" || state.phase === "stage2";

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          key="overlay"
          data-testid="guardian-overlay"
          className="pointer-events-auto fixed inset-0"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.18 }}
        >
          <div
            data-testid="guardian-backdrop"
            className="absolute inset-0 bg-slate-950/60 backdrop-blur-[2px]"
            onClick={onClose}
          />
          {scanning && !reduced && (
            <motion.div
              aria-hidden="true"
              data-testid="page-scan-line"
              className="pointer-events-none absolute inset-x-0 h-24"
              style={{
                background:
                  "linear-gradient(to bottom, rgba(212,72,154,0) 0%, rgba(212,72,154,0.28) 85%, rgba(255,255,255,0.85) 100%)",
                borderBottom: "2px solid rgba(255,255,255,0.9)",
              }}
              initial={{ top: "-6rem" }}
              animate={{ top: ["-6rem", "100%"] }}
              transition={{ duration: 2.2, repeat: Infinity, ease: "linear" }}
            />
          )}
          <div className="pointer-events-none absolute inset-0 flex items-center justify-center p-4">
            <motion.div
              ref={dialogRef}
              role="dialog"
              aria-modal="true"
              aria-label="MoMo Guardian"
              tabIndex={-1}
              style={{ outline: "none" }}
              data-testid="guardian-dialog"
              className="pointer-events-auto max-h-[calc(100vh-2rem)] w-full max-w-[400px] overflow-y-auto rounded-card bg-white px-4 pb-0 pt-4 text-slate-900 shadow-2xl outline-none"
              initial={{ opacity: 0, scale: 0.96, y: 12 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              transition={{ type: "spring", stiffness: 380, damping: 30 }}
            >
              <header className="mb-3 flex items-center justify-between">
                <div className="flex items-center gap-2 text-momo">
                  <ShieldIcon className="h-7 w-7" />
                  <span className="text-lg font-bold">MoMo Guardian</span>
                </div>
                <button
                  type="button"
                  aria-label="Đóng"
                  data-testid="overlay-close"
                  onClick={onClose}
                  className="g-icon-btn -mr-2"
                >
                  <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" aria-hidden="true">
                    <path d="M6 6l12 12M18 6L6 18" />
                  </svg>
                </button>
              </header>
              <div className="pb-4">
              {read && state.phase !== "error" && <ReadSummary info={read} />}
              {state.phase === "scanning" && (
                <ScanAnimation phase="scanning" charCount={state.charCount} screenshot={scan ?? undefined} />
              )}
              {state.phase === "stage2" && (
                <div className="space-y-3">
                  <Stage2Banner event={state.stage2} />
                  <ScanAnimation phase="stage2" charCount={state.charCount} screenshot={scan ?? undefined} />
                </div>
              )}
              {state.phase === "final" && <ResultPanel response={state.response} webUrl={webUrl} onClose={onClose} />}
              {state.phase === "error" && <ErrorPanel message={state.message} onRetry={onRetry} onClose={onClose} />}
              </div>
            </motion.div>
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}