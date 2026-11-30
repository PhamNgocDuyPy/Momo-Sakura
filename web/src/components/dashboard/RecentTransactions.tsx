import { formatVnd } from "../../lib/amount";
import Card from "../ui/Card";
import { useShowMore } from "../ui/ShowMore";
import { EmptyState } from "../ui/StateMessage";
import type { WalletSummary } from "../../types/api";

export function formatDate(iso: string): string {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(iso);
  return m ? `${m[3]}/${m[2]}/${m[1]}` : iso;
}

export const RECENT_LIMIT = 5;

export default function RecentTransactions({
  transactions,
}: {
  transactions: WalletSummary["recent_transactions"];
}) {
  const { visible, toggle } = useShowMore(transactions.slice(0, 10), RECENT_LIMIT, { more: "Xem thêm giao dịch" });
  return (
    <Card headingId="recent-title" title="Giao dịch gần đây">
      {transactions.length === 0 ? (
        <EmptyState>Chưa có giao dịch.</EmptyState>
      ) : (
        <>
          <ul className="divide-y divide-line">
            {visible.map((t) => (
              <li key={t.id} className="flex items-center justify-between gap-3 py-3 text-sm">
                <div className="min-w-0">
                  <div className="truncate font-medium">{t.counterparty}</div>
                  <div className="text-xs text-ink-muted">{formatDate(t.at)}</div>
                </div>
                <div className={`shrink-0 font-semibold ${t.direction === "IN" ? "text-safe" : "text-ink"}`}>
                  {t.direction === "IN" ? "+" : "-"}
                  {formatVnd(t.amount_vnd)}
                </div>
              </li>
            ))}
          </ul>
          {toggle}
        </>
      )}
    </Card>
  );
}
