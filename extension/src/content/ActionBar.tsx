import type { ReactNode } from "react";

/** Action buttons pinned to the bottom of the scrolling overlay so they stay visible on long cards. */
export default function ActionBar({ children }: { children: ReactNode }) {
  return (
    <div
      data-testid="action-bar"
      className="sticky bottom-0 z-10 -mx-4 -mb-4 mt-3 flex flex-col gap-2 rounded-b-card border-t border-slate-200 bg-white px-4 pb-4 pt-3"
    >
      {children}
    </div>
  );
}