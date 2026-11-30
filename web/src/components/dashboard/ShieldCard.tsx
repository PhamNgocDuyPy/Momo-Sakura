import type { ShieldStats } from "../../types/api";
import Card from "../ui/Card";
import { ShieldIcon } from "../guardian/GuardianBubble";

const TIERS: { key: "ALLOW" | "SOFT_FRICTION" | "HARD_HOLD"; label: string; dot: string }[] = [
  { key: "ALLOW", label: "Cho phép", dot: "bg-emerald-500" },
  { key: "SOFT_FRICTION", label: "Cần cân nhắc", dot: "bg-amber-500" },
  { key: "HARD_HOLD", label: "Tạm giữ", dot: "bg-red-500" },
];

/** "Lá chắn" summary: how many checks Guardian ran and how each ended. */
export default function ShieldCard({ stats }: { stats: ShieldStats }) {
  return (
    <Card headingId="shield-title" title="Guardian đã bảo vệ bạn">
      <div className="flex items-center gap-3">
        <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-momo-tint text-momo">
          <ShieldIcon className="h-7 w-7" />
        </span>
        <p className="text-sm text-slate-700">
          Số lần kiểm tra
          <strong data-testid="shield-checks" className="block text-2xl font-bold text-slate-900">
            {stats.checks}
          </strong>
        </p>
      </div>
      <ul className="mt-3 grid grid-cols-3 gap-2">
        {TIERS.map((t) => (
          <li key={t.key} className="rounded-btn bg-slate-50 px-1 py-2 text-center">
            <span className="block text-lg font-semibold text-slate-900">{stats[t.key]}</span>
            <span className="mt-0.5 flex items-center justify-center gap-1 whitespace-nowrap text-xs text-slate-600">
              <span aria-hidden="true" className={`h-2 w-2 shrink-0 rounded-full ${t.dot}`} />
              {t.label}
            </span>
          </li>
        ))}
      </ul>
    </Card>
  );
}
