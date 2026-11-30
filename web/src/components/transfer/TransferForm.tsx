import { parseAmount } from "../../lib/amount";
import Button from "../ui/Button";

export interface TransferFormValues {
  bankBin: string;
  accountNumber: string;
  amountText: string;
  memo: string;
}

export function parsedAmount(values: TransferFormValues): number | null {
  const n = parseAmount(values.amountText);
  return n !== null && n > 0 ? n : null;
}

export function isFormValid(values: TransferFormValues): boolean {
  return (
    /^\d{6}$/.test(values.bankBin) &&
    /^\d{6,19}$/.test(values.accountNumber) &&
    parsedAmount(values) !== null
  );
}

interface Props {
  values: TransferFormValues;
  onChange: (values: TransferFormValues) => void;
  onSubmit: () => void;
}

export const FIELD_INPUT = "mt-1 min-h-tap w-full rounded-btn border border-slate-300 bg-white px-3 py-2 text-base";
const LABEL = "block text-sm font-medium text-slate-800";

export default function TransferForm({ values, onChange, onSubmit }: Props) {
  const set = (patch: Partial<TransferFormValues>): void => onChange({ ...values, ...patch });
  return (
    <form
      className="space-y-4 rounded-card bg-white p-4 shadow-card"
      onSubmit={(e) => {
        e.preventDefault();
        onSubmit();
      }}
    >
      <label className={LABEL}>
        Mã ngân hàng (BIN)
        <input
          className={FIELD_INPUT}
          inputMode="numeric"
          value={values.bankBin}
          onChange={(e) => set({ bankBin: e.target.value.trim() })}
        />
      </label>
      <label className={LABEL}>
        Số tài khoản
        <input
          className={FIELD_INPUT}
          inputMode="numeric"
          value={values.accountNumber}
          onChange={(e) => set({ accountNumber: e.target.value.trim() })}
        />
      </label>
      <label className={LABEL}>
        Số tiền
        <input
          className={FIELD_INPUT}
          value={values.amountText}
          onChange={(e) => set({ amountText: e.target.value })}
        />
      </label>
      <label className={LABEL}>
        Lời nhắn
        <input
          className={FIELD_INPUT}
          maxLength={100}
          value={values.memo}
          onChange={(e) => set({ memo: e.target.value })}
        />
      </label>
      <Button type="submit" block disabled={!isFormValid(values)}>
        Tiếp tục
      </Button>
    </form>
  );
}
