import type { DecisionTier } from "../../types/api";

export interface TierStyle {
  /** Card surface: background + border. */
  box: string;
  /** Heading / label text colour (WCAG AA on `box`). */
  title: string;
  /** Solid small badge. */
  badge: string;
  /** Template wording for the tier label. */
  label: string;
}

/** One place for tier colours: ALLOW emerald, SOFT_FRICTION amber, HARD_HOLD red. Never green before a final verdict. */
export const TIER_STYLE: Record<DecisionTier, TierStyle> = {
  ALLOW: {
    box: "border-emerald-300 bg-emerald-50",
    title: "text-emerald-800",
    badge: "bg-emerald-100 text-emerald-800",
    label: "Chưa thấy dấu hiệu bất thường",
  },
  SOFT_FRICTION: {
    box: "border-amber-300 bg-amber-50",
    title: "text-amber-900",
    badge: "bg-amber-100 text-amber-900",
    label: "Cần kiểm tra thêm trước khi chuyển",
  },
  HARD_HOLD: {
    box: "border-red-300 bg-red-50",
    title: "text-red-800",
    badge: "bg-red-100 text-red-800",
    label: "Guardian đã tạm giữ giao dịch này",
  },
};
