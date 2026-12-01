import { useState } from "react";

/** Returns the visible slice and a toggle button; the button is null when everything already fits. */
export function useShowMore<T>(items: T[], limit: number, labels: { more: string; less?: string }) {
  const [expanded, setExpanded] = useState(false);
  const visible = expanded ? items : items.slice(0, limit);
  const toggle =
    items.length > limit ? (
      <button
        type="button"
        data-testid="show-more"
        aria-expanded={expanded}
        onClick={() => setExpanded((v) => !v)}
        className="mt-2 min-h-tap w-full rounded-btn text-sm font-semibold text-momo hover:bg-momo-tint"
      >
        {expanded ? (labels.less ?? "Thu gọn") : labels.more}
      </button>
    ) : null;
  return { visible, toggle };
}
