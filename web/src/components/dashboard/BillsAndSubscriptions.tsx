import { formatVnd } from "../../lib/amount";
import Card from "../ui/Card";
import { EmptyState } from "../ui/StateMessage";
import type { WalletSummary } from "../../types/api";
import { formatDate } from "./RecentTransactions";

type Bill = WalletSummary["bills"][number];

/** Keeps only the newest period of each provider, in first-seen provider order. */
export function latestBillPerProvider(bills: Bill[]): Bill[] {
  const latest = new Map<string, Bill>();
  for (const b of bills) {
    const cur = latest.get(b.provider_id);
    if (!cur || b.period > cur.period || (b.period === cur.period && b.due_date > cur.due_date)) {
      latest.set(b.provider_id, b);
    }
  }
  return [...latest.values()];
}

export default function BillsAndSubscriptions({
  bills: allBills,
  subscriptions,
}: {
  bills: WalletSummary["bills"];
  subscriptions: WalletSummary["subscriptions"];
}) {
  const bills = latestBillPerProvider(allBills);
  return (
    <Card headingId="bills-title" title="Hóa đơn và gói định kỳ">
      {bills.length === 0 && subscriptions.length === 0 ? (
        <EmptyState>Không có hóa đơn hay gói định kỳ.</EmptyState>
      ) : (
        <ul className="divide-y divide-slate-100 text-sm">
          {bills.map((b) => (
            <li key={`${b.provider_id}-${b.period}`} className="flex justify-between gap-3 py-3">
              <div className="min-w-0">
                <div className="font-medium">{b.provider_name}</div>
                <div className="text-xs text-slate-600">Đến hạn {formatDate(b.due_date)}</div>
              </div>
              <div className="shrink-0 font-semibold">{formatVnd(b.amount_vnd)}</div>
            </li>
          ))}
          {subscriptions.map((s) => (
            <li key={s.id} className="flex justify-between gap-3 py-3">
              <div className="min-w-0">
                <div className="font-medium">{s.name}</div>
                <div className="text-xs text-slate-600">Gia hạn {formatDate(s.renewal_date)}</div>
              </div>
              <div className="shrink-0 font-semibold">{formatVnd(s.amount_vnd)}</div>
            </li>
          ))}
        </ul>
      )}
    </Card>
  );
}
