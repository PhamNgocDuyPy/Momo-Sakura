import type { ContextChoice } from "../../types/api";
import Button from "../ui/Button";

const CHOICES: { value: ContextChoice; label: string }[] = [
  { value: "IN_STORE", label: "Mua tại cửa hàng" },
  { value: "ONLINE_ORDER", label: "Đơn hàng online" },
  { value: "URGENT_RELATIVE", label: "Người thân nhờ gấp" },
  { value: "AUTHORITY_REQUEST", label: "Cơ quan chức năng yêu cầu" },
];

interface Props {
  onChoose: (choice: ContextChoice) => void;
  disabled?: boolean;
  /** Opens the Guardian popup so the user can share a chat screenshot (origin CONTEXT_CHAT). */
  onInviteChatImage?: () => void;
}

export default function ContextElicitation({ onChoose, disabled = false, onInviteChatImage }: Props) {
  return (
    <section aria-label="Bối cảnh giao dịch" className="rounded-card border border-slate-200 bg-white p-4">
      <p className="text-base font-semibold">Bạn chuyển tiền này vì lý do gì?</p>
      <div className="mt-2 grid grid-cols-2 gap-2">
        {CHOICES.map((c) => (
          <Button key={c.value} variant="secondary" size="sm" disabled={disabled} onClick={() => onChoose(c.value)}>
            {c.label}
          </Button>
        ))}
      </div>
      {onInviteChatImage && (
        <Button variant="ghost" size="sm" block disabled={disabled} onClick={onInviteChatImage} className="mt-2 text-momo">
          Chia sẻ ảnh chụp đoạn chat để Guardian xem giúp
        </Button>
      )}
    </section>
  );
}
