import { Bar, BarChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { formatVnd } from "../../lib/amount";
import Card from "../ui/Card";
import { EmptyState } from "../ui/StateMessage";
import type { WalletSummary } from "../../types/api";

export default function SpendingChart({ data }: { data: WalletSummary["spending_by_category"] }) {
  return (
    <Card headingId="spending-title" title="Chi tiêu theo danh mục">
      {data.length === 0 ? (
        <EmptyState>Chưa có chi tiêu trong tháng này.</EmptyState>
      ) : (
        <>
          <div className="h-48 w-full" data-testid="spending-chart">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={data} margin={{ top: 4, right: 4, bottom: 4, left: 0 }}>
                <XAxis dataKey="label_vi" tick={{ fontSize: 13, fill: "#475569" }} interval="preserveStartEnd" axisLine={false} tickLine={false} />
                <YAxis hide />
                <Tooltip formatter={(v) => (typeof v === "number" ? formatVnd(v) : String(v ?? ""))} />
                <Bar dataKey="total_vnd" fill="#a50064" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
          <ul className="mt-3 space-y-2 text-sm">
            {data.map((c) => (
              <li key={c.category} className="flex justify-between gap-2">
                <span className="text-slate-700">{c.label_vi}</span>
                <span className="font-medium">{formatVnd(c.total_vnd)}</span>
              </li>
            ))}
          </ul>
        </>
      )}
    </Card>
  );
}
