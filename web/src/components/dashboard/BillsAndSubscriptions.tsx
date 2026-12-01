import { formatVnd } from "../../lib/amount";
import Card from "../ui/Card";
import { useShowMore } from "../ui/ShowMore";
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

interface Row {
  key: string;
  name: string;
  date: string;
  when: string;
  amount: number;
}

export const BILLS_LIMIT = 4;

export default function BillsAndSubscriptions({
  bills: allBills,
  subscriptions,
}: {
  bills: WalletSummary["bills"];
  subscriptions: WalletSummary["subscriptions"];
}) {
  // Bills and subscriptions in one list, soonest first, so the next payment is always on top.
  const rows: Row[] = [
    ...latestBillPerProvider(allBills).map((b) => ({
      key: `${b.provider_id}-${b.period}`,
      name: b.provider_name,
      date: b.due_date,
      when: `Đến hạn ${formatDate(b.due_date)}`,
      amount: b.amount_vnd,
    })),
    ...subscriptions.map((s) => ({
      key: s.id,
      name: s.name,
      date: s.renewal_date,
      when: `Gia hạn ${formatDate(s.renewal_date)}`,
      amount: s.amount_vnd,
    })),
  ].sort((a, b) => a.date.localeCompare(b.date));
  const { visible, toggle } = useShowMore(rows, BILLS_LIMIT, { more: `Xem tất cả ${rows.length} khoản` });
  return (
    <Card headingId="bills-title" title="Sắp phải trả">
      {rows.length === 0 ? (
        <EmptyState>Không có hóa đơn hay gói định kỳ.</EmptyState>
      ) : (
        <>
          <ul className="divide-y divide-line text-sm">
            {visible.map((r) => (
              <li key={r.key} className="flex justify-between gap-3 py-3">
                <div className="min-w-0">
                  <div className="font-medium">{r.name}</div>
                  <div className="text-xs text-ink-muted">{r.when}</div>
                </div>
                <div className="shrink-0 font-semibold">{formatVnd(r.amount)}</div>
              </li>
            ))}
          </ul>
          {toggle}
        </>
      )}
    </Card>
  );
}
