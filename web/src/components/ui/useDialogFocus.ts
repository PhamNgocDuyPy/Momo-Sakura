import { useEffect, useRef, type RefObject } from "react";

const FOCUSABLE =
  'a[href], button:not([disabled]), textarea:not([disabled]), input:not([disabled]):not([type="hidden"]), select:not([disabled]), [tabindex]:not([tabindex="-1"])';

/**
 * Dialog behaviour (Req 40.2): moves focus into the dialog when it opens, keeps Tab inside,
 * closes on Esc, and returns focus to the element that had it before.
 */
export function useDialogFocus(
  active: boolean,
  ref: RefObject<HTMLElement | null>,
  onClose: () => void,
  /** Where focus goes on close when the opener is gone (it may unmount in the same render that opens the dialog). */
  fallback?: () => HTMLElement | null,
): void {
  const fallbackRef = useRef(fallback);
  fallbackRef.current = fallback;
  const closeRef = useRef(onClose);
  closeRef.current = onClose;

  useEffect(() => {
    if (!active) return;
    const active0 = document.activeElement;
    const previous = active0 instanceof HTMLElement && active0 !== document.body ? active0 : null;
    const node = ref.current;
    const focusables = (): HTMLElement[] => (node ? Array.from(node.querySelectorAll<HTMLElement>(FOCUSABLE)) : []);
    // Focus the dialog itself first so screen readers announce its name; Tab then reaches the first control.
    node?.focus({ preventScroll: true });

    const onKey = (e: KeyboardEvent): void => {
      if (e.key === "Escape") {
        e.stopPropagation();
        closeRef.current();
        return;
      }
      if (e.key !== "Tab" || !node) return;
      const items = focusables();
      if (items.length === 0) {
        e.preventDefault();
        return;
      }
      const first = items[0]!;
      const last = items[items.length - 1]!;
      const current = document.activeElement;
      if (e.shiftKey && (current === first || current === node)) {
        e.preventDefault();
        last.focus();
      } else if (!e.shiftKey && current === last) {
        e.preventDefault();
        first.focus();
      }
    };
    // The opener may unmount while the dialog is open (the Guardian bubble hides itself) and come back
    // as a new element; remember its test id so focus can find the replacement.
    const testId = previous?.dataset.testid;
    const openerId = testId && /^[\w-]+$/.test(testId) ? testId : null;
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("keydown", onKey);
      if (previous && document.contains(previous)) {
        previous.focus({ preventScroll: true });
        return;
      }
      // Wait one frame for the opener to re-render.
      requestAnimationFrame(() => {
        const byId = openerId ? document.querySelector<HTMLElement>(`[data-testid="${openerId}"]`) : null;
        (byId ?? fallbackRef.current?.() ?? null)?.focus({ preventScroll: true });
      });
    };
  }, [active, ref]);
}
