import type { DecisionTier } from "../shared/types";
import { TIER_STYLE } from "./tier";
/** Round icon: a shape (tick / exclamation / cross) as well as a colour, so tiers do not rely on colour alone. */
export default function TierIcon({ tier }: { tier: DecisionTier }) {
  const s = TIER_STYLE[tier];
  return (
    <span
      aria-hidden="true"
      className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-white ${s.chip}`}
    >
      <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round">
        <path d={s.icon} />
      </svg>
    </span>
  );
}