import { useState } from "react";
import QRCode from "qrcode";
import { ApiError, api } from "../../services/api";
import type { DecisionTier } from "../../types/api";
import Button, { buttonClass } from "../ui/Button";

interface Props {
  verdictId: string;
  tier: DecisionTier;
  /** `ui_hints.handoff_allowed` from the verdict. */
  handoffAllowed: boolean;
  bankBin: string;
  accountNumber: string;
  amountVnd: number | null;
  memo?: string | null;
}

const ERROR_VI: Record<string, string> = {
  HANDOFF_BLOCKED_HARD_HOLD:
    "Guardian đang tạm giữ giao dịch này nên không xuất mã QR sang app ngân hàng.",
  COOLDOWN_NOT_FINISHED:
    "Bạn cần hoàn tất thời gian chờ và các câu hỏi kiểm tra trước khi chuyển sang app ngân hàng.",
};

const HARD_LINE_VI = "Guardian đang tạm giữ nên không xuất mã QR.";

export function handoffErrorText(e: unknown): string {
  if (e instanceof ApiError) {
    const fixed = ERROR_VI[e.code];
    if (fixed) return fixed;
    if (e.messageVi) return e.messageVi;
  }
  return "Chưa tạo được mã QR lúc này. Bạn thử lại sau nhé.";
}

/** Exports the checked transfer as a VietQR for the user's own banking app. Never offered on HARD_HOLD. */
export default function BankHandoff({
  verdictId,
  tier,
  handoffAllowed,
  bankBin,
  accountNumber,
  amountVnd,
  memo,
}: Props) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [qrUrl, setQrUrl] = useState<string | null>(null);
  const [deeplink, setDeeplink] = useState<string | null>(null);

  const generate = async (): Promise<void> => {
    setBusy(true);
    setError(null);
    try {
      const res = await api.encodeQr({
        purpose: "BANK_HANDOFF",
        verdict_id: verdictId,
        bank_bin: bankBin,
        account_number: accountNumber,
        amount_vnd: amountVnd,
        memo: (memo ?? "").slice(0, 25),
      });
      setQrUrl(await QRCode.toDataURL(res.payload, { margin: 1, width: 280, errorCorrectionLevel: "M" }));
      setDeeplink(res.deeplink);
    } catch (e) {
      setQrUrl(null);
      setDeeplink(null);
      setError(handoffErrorText(e));
    } finally {
      setBusy(false);
    }
  };

  // HARD_HOLD hides the action instead of showing a disabled button.
  if (tier === "HARD_HOLD") {
    return (
      <p data-testid="bank-handoff-blocked" className="text-sm text-slate-700">
        {HARD_LINE_VI}
      </p>
    );
  }
  if (!handoffAllowed) return null;

  return (
    <div data-testid="bank-handoff" className="space-y-2 rounded-card border border-slate-200 bg-white p-3">
      <Button
        variant="secondary"
        block
        data-testid="bank-handoff-button"
        disabled={busy}
        onClick={() => void generate()}
      >
        {busy ? "Đang tạo mã QR…" : "Chuyển sang app ngân hàng"}
      </Button>
      {error && (
        <div role="alert" data-testid="bank-handoff-error" className="space-y-2 rounded-btn bg-red-50 p-3 text-sm text-red-800">
          <p>{error}</p>
          <Button variant="danger" size="sm" disabled={busy} onClick={() => void generate()}>
            Thử lại
          </Button>
        </div>
      )}
      {qrUrl && (
        <div className="space-y-2 text-center" data-testid="bank-handoff-result">
          <img src={qrUrl} alt="Mã VietQR để mở trong app ngân hàng" className="mx-auto h-56 w-56 max-w-full rounded-btn border border-slate-200" />
          <a
            href={qrUrl}
            download="momo-guardian-vietqr.png"
            data-testid="bank-handoff-download"
            className="flex min-h-tap items-center justify-center rounded-btn bg-slate-100 px-3 py-2 text-sm font-medium text-slate-800"
          >
            Tải mã QR
          </a>
          {deeplink && (
            <a
              href={deeplink}
              data-testid="bank-handoff-deeplink"
              className={buttonClass("primary", "w-full", "sm")}
            >
              Mở app ngân hàng
            </a>
          )}
        </div>
      )}
    </div>
  );
}
