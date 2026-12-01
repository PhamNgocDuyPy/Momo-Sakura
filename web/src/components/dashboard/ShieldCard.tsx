import type { ShieldStats } from "../../types/api";
import Card from "../ui/Card";
import { ShieldIcon } from "../guardian/GuardianBubble";

const TIERS: { key: "ALLOW" | "SOFT_FRICTION" | "HARD_HOLD"; label: string; dot: string }[] = [
  { key: "ALLOW", label: "Cho phép", dot: "bg-safe" },
  { key: "SOFT_FRICTION", label: "Cần cân nhắc", dot: "bg-caution" },
  { key: "HARD_HOLD", label: "Tạm giữ", dot: "bg-danger" },
];

/** "Lá chắn" summary: how many checks Guardian ran and how each ended. */
export default function ShieldCard({ stats, onCheck }: { stats: ShieldStats; onCheck?: () => void }) {
  const empty = stats.checks === 0;
  return (
    <Card headingId="shield-title" title="Lá chắn Guardian">
      <div className="flex items-center gap-3">
        <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-momo-tint text-momo">
          <ShieldIcon className="h-7 w-7" />
        </span>
        <p className="text-sm text-ink-muted">
          Số lần kiểm tra
          <strong data-testid="shield-checks" className="block text-2xl font-bold text-ink">
            {stats.checks}
          </strong>
        </p>
      </div>
      {empty ? (
        <div data-testid="shield-empty" className="mt-3 rounded-btn bg-momo-50 p-3 text-sm text-ink">
          <p>Nhận được tin nhắn đòi chuyển tiền? Sao chép tin đó rồi để Guardian kiểm tra trước khi chuyển.</p>
          {onCheck && (
            <button
              type="button"
              onClick={onCheck}
              className="mt-2 min-h-tap font-semibold text-momo underline-offset-4 hover:underline"
            >
              Kiểm tra một tin nhắn
            </button>
          )}
        </div>
      ) : (
        <ul className="mt-3 grid grid-cols-3 gap-2">
          {TIERS.map((t) => (
            <li key={t.key} className="rounded-btn bg-canvas px-1 py-2 text-center">
              <span className="block text-lg font-semibold text-ink">{stats[t.key]}</span>
              <span className="mt-0.5 flex items-center justify-center gap-1 whitespace-nowrap text-xs text-ink-muted">
                <span aria-hidden="true" className={`h-2 w-2 shrink-0 rounded-full ${t.dot}`} />
                {t.label}
              </span>
            </li>
          ))}
        </ul>
      )}
    </Card>
  );
}
