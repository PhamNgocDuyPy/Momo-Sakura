import type { ReactNode } from "react";
import { Link } from "react-router-dom";

const TILE =
  "flex min-h-[84px] flex-col items-center justify-center gap-2 rounded-card bg-white px-1 py-3 text-center text-xs font-semibold text-slate-800 shadow-card " +
  "transition-colors hover:bg-momo-tint focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-momo-ring focus-visible:ring-offset-2";
const ICON = "flex h-10 w-10 items-center justify-center rounded-full bg-momo-tint text-momo";

export function ActionLink({ to, icon, children }: { to: string; icon: ReactNode; children: ReactNode }) {
  return (
    <Link to={to} className={TILE}>
      <span className={ICON}>{icon}</span>
      {children}
    </Link>
  );
}

export function ActionButton({ onClick, icon, children, testId }: { onClick: () => void; icon: ReactNode; children: ReactNode; testId?: string }) {
  return (
    <button type="button" onClick={onClick} data-testid={testId} className={TILE}>
      <span className={ICON}>{icon}</span>
      {children}
    </button>
  );
}
