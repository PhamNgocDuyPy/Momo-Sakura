import type { DecisionTier } from "../../types/api";
import { TIER_STYLE } from "./tier";

/** Small pill with the tier wording. Colour meaning is fixed by TIER_STYLE. */
export default function TierBadge({ tier, className = "" }: { tier: DecisionTier; className?: string }) {
  const s = TIER_STYLE[tier];
  return (
    <span
      data-testid="tier-badge"
      data-tier={tier}
      className={`inline-flex items-center rounded-full px-3 py-1 text-xs font-semibold ${s.badge} ${className}`}
    >
      {s.label}
    </span>
  );
}
