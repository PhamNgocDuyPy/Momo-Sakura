import { formatVnd } from "../../lib/amount";
import Card from "../ui/Card";
import { EmptyState } from "../ui/StateMessage";
import type { WalletSummary } from "../../types/api";

type Budget = WalletSummary["budgets"][number];

/** Bar colour from the integer percentage: yellow from 80%, red from 100%. */
export function budgetColor(percentUsed: number): "green" | "yellow" | "red" {
  if (percentUsed >= 100) return "red";
  if (percentUsed >= 80) return "yellow";
  return "green";
}

const BAR_CLASS = { green: "bg-emerald-500", yellow: "bg-amber-500", red: "bg-red-500" } as const;

export default function BudgetList({ budgets }: { budgets: Budget[] }) {
  return (
    <Card headingId="budget-title" title="Ngân sách tháng này">
      {budgets.length === 0 ? (
        <EmptyState>Chưa đặt ngân sách.</EmptyState>
      ) : (
        <ul className="space-y-3">
          {budgets.map((b) => {
            const color = budgetColor(b.percent_used);
            return (
              <li key={b.category} data-testid={`budget-${b.category}`} data-color={color}>
                <div className="flex flex-wrap justify-between gap-x-2 text-sm">
                  <span className="font-medium">{b.label_vi}</span>
                  <span className="text-slate-600">
                    {formatVnd(b.spent_vnd)} / {formatVnd(b.limit_vnd)} ({b.percent_used}%)
                  </span>
                </div>
                <div
                  role="progressbar"
                  aria-label={`Đã dùng ${b.percent_used}% ngân sách ${b.label_vi}`}
                  aria-valuemin={0}
                  aria-valuemax={100}
                  aria-valuenow={Math.min(b.percent_used, 100)}
                  className="mt-1 h-2 w-full rounded-full bg-slate-200"
                >
                  <div
                    className={`h-2 rounded-full ${BAR_CLASS[color]}`}
                    style={{ width: `${Math.min(b.percent_used, 100)}%` }}
                  />
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </Card>
  );
}
