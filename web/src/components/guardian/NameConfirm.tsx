import { useState } from "react";
import { digitsOnly, splitDigits } from "../../lib/digits";
import type { NameConfirmation } from "../../types/api";
import Button from "../ui/Button";
import SandboxBadge from "./SandboxBadge";

interface Props {
  confirmation: NameConfirmation;
  busy?: boolean;
  /** User tapped "Đúng người nhận". */
  onConfirm: () => void;
  /** User tapped "Sai, sửa số" (lets the parent record the rejection). */
  onReject?: () => void;
  /** User submitted a corrected account number; parent re-runs /api/name/inquiry. */
  onCorrect: (accountNumber: string) => void;
}

/** Two-step confirmation of an OCR-read account (R2): NAPAS sandbox name + spaced digits. */
export default function NameConfirm({ confirmation, busy = false, onConfirm, onReject, onCorrect }: Props) {
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState("");
  const digits = splitDigits(confirmation.account_digits_spaced);

  const startEdit = (): void => {
    setDraft(digits.join(""));
    setEditing(true);
    onReject?.();
  };

  const submit = (): void => {
    const next = digitsOnly(draft);
    if (next.length === 0) return;
    onCorrect(next);
    setEditing(false);
  };

  return (
    <section aria-label="Xác nhận người nhận" className="rounded-card border border-slate-200 bg-white p-4">
      <div className="flex items-start justify-between gap-2">
        <p className="text-sm font-semibold">Guardian đọc được tài khoản từ ảnh. Bạn kiểm tra lại nhé.</p>
        {confirmation.sandbox && <SandboxBadge />}
      </div>
      <p className="mt-2 text-xs text-slate-600">{confirmation.bank_name ?? "Ngân hàng chưa xác định"}</p>
      <p data-testid="name-confirm-digits" className="mt-1 font-mono text-lg tracking-widest">
        {digits.join(" ")}
      </p>
      <p data-testid="name-confirm-name" className="mt-1 text-sm font-semibold">
        {confirmation.found && confirmation.display_name
          ? confirmation.display_name
          : "Không tìm thấy tên chủ tài khoản"}
      </p>

      {editing ? (
        <div className="mt-3 flex gap-2">
          <input
            aria-label="Số tài khoản đúng"
            inputMode="numeric"
            className="min-h-tap min-w-0 flex-1 rounded-btn border border-slate-300 px-3 text-base"
            value={draft}
            onChange={(e) => setDraft(digitsOnly(e.target.value))}
          />
          <Button size="sm" disabled={busy || draft.length === 0} onClick={submit}>
            Tra lại
          </Button>
        </div>
      ) : (
        <div className="mt-3 flex gap-2">
          <Button size="sm" className="flex-1" disabled={busy} onClick={onConfirm}>
            Đúng người nhận
          </Button>
          <Button variant="secondary" size="sm" className="flex-1" disabled={busy} onClick={startEdit}>
            Sai, sửa số
          </Button>
        </div>
      )}
    </section>
  );
}
