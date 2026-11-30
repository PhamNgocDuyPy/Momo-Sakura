import type { DecisionTier } from "../shared/types";
// Colours and wording match the web app: emerald / amber / red, never "an toàn tuyệt đối".
export const TIER_STYLE: Record<
  DecisionTier,
  { box: string; title: string; chip: string; label: string; icon: string }
> = {
  ALLOW: {
    box: "border-safe-line bg-safe-bg",
    title: "text-safe-text",
    chip: "bg-emerald-700",
    label: "Chưa thấy dấu hiệu bất thường",
    icon: "M5 12.5l4.2 4.2L19 7",
  },
  SOFT_FRICTION: {
    box: "border-caution-line bg-caution-bg",
    title: "text-caution-text",
    chip: "bg-amber-600",
    label: "Cần kiểm tra thêm trước khi chuyển",
    icon: "M12 7v6M12 16.8v.2",
  },
  HARD_HOLD: {
    box: "border-danger-line bg-danger-bg",
    title: "text-danger-text",
    chip: "bg-red-700",
    label: "Guardian đã tạm giữ giao dịch này",
    icon: "M7 7l10 10M17 7L7 17",
  },
};
export const CALM_BANNER_VI = "MoMo không bao giờ gọi điện yêu cầu bạn chuyển tiền";
export const CALM_MAX_BULLETS = 3;
/** Shown when the backend asks for the recipient name to be confirmed (R2, account read from an image). */
export const NAME_CONFIRM_NOTE_VI =
  "Số tài khoản đọc từ ảnh chưa được xác nhận. Hãy mở MoMo Guardian để xác nhận tên người nhận trước khi chuyển tiền.";
/** `tel:` link with only digits and a leading plus. */
export function telHref(phone: string): string {
  return `tel:${phone.replace(/[^\d+]/g, "")}`;
}
export function coolingText(seconds: number): string | null {
  if (!Number.isFinite(seconds) || seconds <= 0) return null;
  const when = seconds >= 60 ? `${Math.round(seconds / 60)} phút` : `${seconds} giây`;
  return `Hãy chờ ít nhất ${when} và hỏi lại người thân trước khi quyết định.`;
}