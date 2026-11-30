import { Bar, BarChart, Cell, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { formatVnd } from "../../lib/amount";
import { colors } from "../../../../design/tokens";
import Card from "../ui/Card";
import { useShowMore } from "../ui/ShowMore";
import { EmptyState } from "../ui/StateMessage";
import type { WalletSummary } from "../../types/api";

export const SPENDING_LIMIT = 5;

export default function SpendingChart({ data }: { data: WalletSummary["spending_by_category"] }) {
  const sorted = [...data].sort((a, b) => b.total_vnd - a.total_vnd);
  const { visible, toggle } = useShowMore(sorted, SPENDING_LIMIT, { more: `Xem tất cả ${sorted.length} danh mục` });
  return (
    <Card headingId="spending-title" title="Chi tiêu theo danh mục">
      {data.length === 0 ? (
        <EmptyState>Chưa có chi tiêu trong tháng này.</EmptyState>
      ) : (
        <>
          <div className="h-40 w-full" data-testid="spending-chart">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={sorted} margin={{ top: 4, right: 4, bottom: 4, left: 0 }}>
                <XAxis dataKey="label_vi" hide />
                <YAxis hide />
                <Tooltip formatter={(v) => (typeof v === "number" ? formatVnd(v) : String(v ?? ""))} />
                {/* The top categories (those listed below) are MoMo pink, the rest a light tint. */}
                <Bar dataKey="total_vnd" radius={[4, 4, 0, 0]}>
                  {sorted.map((c, i) => (
                    <Cell key={c.category} fill={i < SPENDING_LIMIT ? colors.momo[600] : colors.momo[200]} />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
          <ul className="mt-3 space-y-2 text-sm">
            {visible.map((c, i) => (
              <li key={c.category} className="flex items-center justify-between gap-2">
                <span className="flex items-center gap-2 text-ink">
                  <span
                    aria-hidden="true"
                    className={`h-2.5 w-2.5 rounded-full ${i < SPENDING_LIMIT ? "bg-momo" : "bg-momo-200"}`}
                  />
                  {c.label_vi}
                </span>
                <span className="font-medium">{formatVnd(c.total_vnd)}</span>
              </li>
            ))}
          </ul>
          {toggle}
        </>
      )}
    </Card>
  );
}
