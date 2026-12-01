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
    box: "border-safe-line bg-safe-bg",
    title: "text-safe-text",
    badge: "bg-safe-bg text-safe-text",
    label: "Chưa thấy dấu hiệu bất thường",
  },
  SOFT_FRICTION: {
    box: "border-caution-line bg-caution-bg",
    title: "text-caution-text",
    badge: "bg-caution-bg text-caution-text",
    label: "Cần kiểm tra thêm trước khi chuyển",
  },
  HARD_HOLD: {
    box: "border-danger-line bg-danger-bg",
    title: "text-danger-text",
    badge: "bg-danger-bg text-danger-text",
    label: "Guardian đã tạm giữ giao dịch này",
  },
};
