import { useRef, useState } from "react";
import { ApiError, api } from "../../services/api";
import type { CheckResponse, FastUnblockPurpose } from "../../types/api";
import Button from "../ui/Button";
import { useDialogFocus } from "../ui/useDialogFocus";

const PURPOSES: { value: FastUnblockPurpose; label: string }[] = [
  { value: "PAY_FAMILY", label: "Gửi tiền cho người nhà" },
  { value: "PAY_GOODS_SERVICES", label: "Thanh toán hàng hóa, dịch vụ" },
  { value: "PAY_RENT", label: "Tiền thuê nhà" },
  { value: "TUITION", label: "Học phí" },
  { value: "LOAN_REPAYMENT", label: "Trả nợ vay" },
  { value: "BUSINESS_PAYMENT", label: "Thanh toán kinh doanh" },
  { value: "OTHER", label: "Mục đích khác" },
];

interface Props {
  verdictId: string;
  onUnblocked: (response: CheckResponse) => void;
  onCancel: () => void;
}

const FIELD = "mt-1 min-h-tap w-full rounded-btn border border-slate-300 bg-white px-3 py-2 text-base";

export default function FastUnblockDialog({ verdictId, onUnblocked, onCancel }: Props) {
  const [code, setCode] = useState("");
  const [purpose, setPurpose] = useState<FastUnblockPurpose>("PAY_FAMILY");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const ref = useRef<HTMLDivElement>(null);
  // Focus moves into the dialog, Tab stays inside, Esc cancels, focus returns to "Mở chặn nhanh".
  useDialogFocus(true, ref, onCancel);

  const submit = async (): Promise<void> => {
    setBusy(true);
    setError(null);
    try {
      const res = await api.fastUnblock({
        verdict_id: verdictId,
        identity_check: { method: "SANDBOX_OTP", code },
        purpose,
      });
      onUnblocked(res);
    } catch (e) {
      setError(
        e instanceof ApiError
          ? (e.messageVi ?? "Không thể mở chặn nhanh. Vui lòng kiểm tra lại mã xác thực.")
          : "Không thể kết nối tới Guardian. Vui lòng thử lại.",
      );
    } finally {
      setBusy(false);
    }
  };
  return (
    <div
      ref={ref}
      role="dialog"
      aria-modal="true"
      aria-label="Mở chặn nhanh"
      tabIndex={-1}
      className="space-y-3 rounded-card border border-slate-300 bg-white p-4 shadow-card focus:outline-none"
    >
      <h3 className="text-lg font-semibold">Mở chặn nhanh</h3>
      <label className="block text-sm font-medium text-slate-800">
        Mã OTP (mô phỏng)
        <input className={FIELD} inputMode="numeric" value={code} onChange={(e) => setCode(e.target.value.trim())} />
      </label>
      <label className="block text-sm font-medium text-slate-800">
        Mục đích chuyển tiền
        <select className={FIELD} value={purpose} onChange={(e) => setPurpose(e.target.value as FastUnblockPurpose)}>
          {PURPOSES.map((p) => (
            <option key={p.value} value={p.value}>
              {p.label}
            </option>
          ))}
        </select>
      </label>
      {error !== null && (
        <p role="alert" className="rounded-btn bg-red-50 p-3 text-sm text-red-800">
          {error}
        </p>
      )}
      <div className="flex gap-2">
        <Button className="flex-1" disabled={busy || code === ""} onClick={() => void submit()}>
          {busy ? "Đang xác thực…" : "Xác thực"}
        </Button>
        <Button variant="secondary" onClick={onCancel}>
          Hủy
        </Button>
      </div>
    </div>
  );
}
