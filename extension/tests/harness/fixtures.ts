import type { CheckResponse, DecisionTier, Stage2Event } from "../../src/shared/types";

export function response(tier: DecisionTier, extra: Partial<CheckResponse> = {}): CheckResponse {
  const base: Record<DecisionTier, CheckResponse["verdict"]> = {
    ALLOW: {
      decision_tier: "ALLOW",
      reason_codes: ["RC_TRUSTED_PAYEE_HISTORY"],
      evidence_bullets: ["Người nhận đã có lịch sử giao dịch với bạn.", "Chưa thấy từ khóa ép chuyển tiền hay đường link lạ."],
      system2_check_questions: [],
      cooling_off_seconds: 0,
    },
    SOFT_FRICTION: {
      decision_tier: "SOFT_FRICTION",
      reason_codes: ["RC_ACCOUNT_SWAP_REQUEST"],
      evidence_bullets: [
        "Người gửi nhờ chuyển tiền vào một tài khoản mới, khác tài khoản bạn vẫn dùng.",
        "Tin nhắn có yếu tố hối thúc: \"chuyển gấp\".",
      ],
      system2_check_questions: ["Bạn đã gọi điện hoặc gọi video qua số cũ để xác minh người này chưa?"],
      cooling_off_seconds: 30,
    },
    HARD_HOLD: {
      decision_tier: "HARD_HOLD",
      reason_codes: ["RC_AUTHORITY_COERCION", "RC_URGENT_THIRD_PARTY_ACCT"],
      evidence_bullets: [
        "Người gửi tự xưng là công an và yêu cầu chuyển tiền để \"xác minh\". Cơ quan chức năng không làm việc này qua tin nhắn.",
        "Có yêu cầu chuyển tiền gấp vào tài khoản của người lạ.",
      ],
      system2_check_questions: ["Cơ quan chức năng có bao giờ yêu cầu chuyển tiền qua tin nhắn không?"],
      cooling_off_seconds: 60,
    },
  };
  return {
    request_id: "r1",
    verdict_id: "v1",
    channel: "FLOW_B",
    verdict: base[tier],
    ui_hints: { calm_shield: false, hotline: null },
    ...extra,
  };
}

export const CALM = response("HARD_HOLD", {
  ui_hints: { calm_shield: true, hotline: "1900 5454 41" },
});

export function stage2(tier: DecisionTier, redAlert: boolean): Stage2Event {
  return {
    event: "stage2",
    request_id: "r1",
    provisional_tier: tier,
    provisional_reason_codes: ["RC_AUTHORITY_COERCION"],
    red_alert: redAlert,
  };
}

export const OCR_TEXT = "Chuyển khoản cho em nhé\nSTK 0123456789 - Vietcombank\nNGUYEN VAN B\nSố tiền 5.000.000đ, gấp";
export const QR_TEXT = "00020101021238570010A00000072701270006970436011301234567890208QRIBFTTA53037045802VN6304ABCD";
