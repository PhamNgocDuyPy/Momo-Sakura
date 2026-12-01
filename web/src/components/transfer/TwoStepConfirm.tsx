import { useState } from "react";
import { formatVnd } from "../../lib/amount";
import Button from "../ui/Button";

interface Props {
  bankBin: string;
  accountNumber: string;
  amountVnd: number;
  memo: string;
  busy?: boolean;
  /** Called only after both steps. Flow A runs here. */
  onConfirm: () => void;
  onBack: () => void;
}

export default function TwoStepConfirm({
  bankBin,
  accountNumber,
  amountVnd,
  memo,
  busy = false,
  onConfirm,
  onBack,
}: Props) {
  const [step, setStep] = useState<1 | 2>(1);
  return (
    <section aria-label="Xác nhận chuyển tiền" className="space-y-3">
      <dl className="rounded-card bg-white p-4 text-base shadow-card">
        <dt className="text-sm text-ink-muted">Ngân hàng (BIN)</dt>
        <dd className="font-medium">{bankBin}</dd>
        <dt className="mt-3 text-sm text-ink-muted">Số tài khoản</dt>
        <dd className="font-medium">{accountNumber}</dd>
        <dt className="mt-3 text-sm text-ink-muted">Số tiền</dt>
        <dd className="text-xl font-bold text-momo">{formatVnd(amountVnd)}</dd>
        {memo !== "" && (
          <>
            <dt className="mt-3 text-sm text-ink-muted">Lời nhắn</dt>
            <dd className="font-medium">{memo}</dd>
          </>
        )}
      </dl>
      {step === 1 ? (
        <Button block onClick={() => setStep(2)}>
          Kiểm tra thông tin
        </Button>
      ) : (
        <Button block disabled={busy} onClick={onConfirm}>
          {busy ? "Guardian đang kiểm tra…" : "Xác nhận chuyển"}
        </Button>
      )}
      <Button variant="ghost" block onClick={onBack}>
        Sửa thông tin
      </Button>
    </section>
  );
}
