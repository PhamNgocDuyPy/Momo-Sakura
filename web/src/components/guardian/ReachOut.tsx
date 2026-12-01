import type { UiHints } from "../../types/api";
import { PhoneIcon } from "../ui/icons";

/**
 * Pre-written text for the "Nhắn cho ..." link. It never contains the suspicious message, the
 * account number or the amount: the contact only learns that the user needs a call back.
 */
export const NOTIFY_CONTACT_VI =
  "Mình vừa nhận một yêu cầu chuyển tiền đáng ngờ. MoMo Guardian đã tạm dừng để mình xác minh. Bạn gọi lại cho mình ngay khi đọc được tin này nhé.";

/** Formats "1900545441" as "1900 5454 41" and "0901234567" as "0901 234 567"; other formats unchanged. */
export function formatPhone(phone: string): string {
  const d = phone.replace(/\D/g, "");
  if (/^1900\d{6}$/.test(d)) return `${d.slice(0, 4)} ${d.slice(4, 8)} ${d.slice(8)}`;
  if (/^0\d{9}$/.test(d)) return `${d.slice(0, 4)} ${d.slice(4, 7)} ${d.slice(7)}`;
  return phone;
}

export function telHref(phone: string): string {
  return `tel:${phone.replace(/[^\d+]/g, "")}`;
}

/** `sms:` with a body. `?&body=` is read by both iOS and Android messaging apps. */
export function smsHref(phone: string, body: string = NOTIFY_CONTACT_VI): string {
  return `sms:${phone.replace(/[^\d+]/g, "")}?&body=${encodeURIComponent(body)}`;
}

const CALL =
  "flex min-h-[56px] items-center gap-2 rounded-btn border border-momo bg-white px-3 py-2 text-momo " +
  "hover:bg-momo-tint focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-momo-ring focus-visible:ring-offset-2";
const TEXT =
  "flex min-h-tap items-center justify-center rounded-btn px-3 py-2 text-sm font-semibold text-momo " +
  "hover:bg-momo-tint focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-momo-ring focus-visible:ring-offset-2";

interface Props {
  hints: Pick<UiHints, "hotline" | "trusted_contacts">;
  testId?: string;
}

/** Call the hotline or a Trusted_Contact, or text a Trusted_Contact to call back (Req 27.9, task 32.2). */
export default function ReachOut({ hints, testId = "reach-out" }: Props) {
  const calls: { key: string; label: string; phone: string }[] = [];
  if (hints.hotline) calls.push({ key: "hotline", label: "Tổng đài", phone: hints.hotline });
  hints.trusted_contacts.forEach((c, i) => calls.push({ key: `tc${i}`, label: `Gọi ${c.name}`, phone: c.phone }));
  if (calls.length === 0) return null;
  return (
    <div data-testid={testId} className="space-y-2">
      <div className={`grid gap-2 ${calls.length > 1 ? "grid-cols-2" : "grid-cols-1"}`}>
        {calls.map((t) => (
          <a key={t.key} href={telHref(t.phone)} className={CALL}>
            <PhoneIcon className="h-5 w-5 shrink-0" />
            <span className="min-w-0 leading-tight">
              <span className="block text-base font-bold">{t.label}</span>
              <span className="block text-sm text-ink-muted">{formatPhone(t.phone)}</span>
            </span>
          </a>
        ))}
      </div>
      {hints.trusted_contacts.map((c, i) => (
        <a key={`sms${i}`} data-testid="notify-contact" href={smsHref(c.phone)} className={TEXT}>
          Nhắn cho {c.name} gọi lại cho bạn
        </a>
      ))}
    </div>
  );
}
