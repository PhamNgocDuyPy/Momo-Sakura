import { useCallback, useEffect, useState } from "react";
import AlertsList from "../components/dashboard/AlertsList";
import BillsAndSubscriptions from "../components/dashboard/BillsAndSubscriptions";
import BudgetList from "../components/dashboard/BudgetList";
import { ActionButton, ActionLink } from "../components/dashboard/QuickActions";
import RecentTransactions from "../components/dashboard/RecentTransactions";
import ShieldCard from "../components/dashboard/ShieldCard";
import SpendingChart from "../components/dashboard/SpendingChart";
import SandboxBadge from "../components/guardian/SandboxBadge";
import Skeleton from "../components/ui/Skeleton";
import { ErrorState } from "../components/ui/StateMessage";
import { FlaskIcon, ScanIcon, SendIcon, SplitIcon } from "../components/ui/icons";
import { formatVnd } from "../lib/amount";
import { readDemoMode } from "../lib/demoMode";
import { api, ApiError } from "../services/api";
import { emptyShieldStats, useGuardianOptional } from "../state/guardianStore";
import type { WalletSummary } from "../types/api";

const LOAD_ERROR_VI = "Không tải được dữ liệu ví. Bạn thử lại sau nhé.";
const OFFLINE_VI = "Không kết nối được tới máy chủ Guardian. Bạn kiểm tra mạng rồi thử lại nhé.";

function DashboardSkeleton() {
  return (
    <div data-testid="dashboard-loading" role="status" aria-label="Đang tải dữ liệu ví" className="space-y-3">
      <Skeleton className="h-32 w-full rounded-card" />
      <Skeleton className="h-56 w-full rounded-card" />
      <Skeleton className="h-40 w-full rounded-card" />
    </div>
  );
}

export default function DashboardPage() {
  const guardian = useGuardianOptional();
  const [summary, setSummary] = useState<WalletSummary | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [attempt, setAttempt] = useState(0);
  const [demo] = useState(() => readDemoMode());
  const dispatch = guardian?.dispatch;

  useEffect(() => {
    let cancelled = false;
    api
      .walletSummary()
      .then((s) => {
        if (cancelled) return;
        setSummary(s);
        setError(null);
        dispatch?.({ type: "SYNC_SHIELD_STATS", stats: s.shield_stats });
      })
      .catch((e: unknown) => {
        if (!cancelled) setError(e instanceof ApiError ? LOAD_ERROR_VI : OFFLINE_VI);
      });
    return () => {
      cancelled = true;
    };
  }, [dispatch, attempt]);

  const retry = useCallback((): void => {
    setError(null);
    setAttempt((n) => n + 1);
  }, []);

  const stats = guardian?.state.shieldStats ?? summary?.shield_stats ?? emptyShieldStats;
  const monthTotal = summary?.spending_by_category.reduce((s, c) => s + c.total_vnd, 0) ?? null;
  const openPopup = (mode?: "SPLIT_BILL"): void => dispatch?.({ type: "OPEN_POPUP", ...(mode ? { mode } : {}) });

  return (
    <main className="space-y-4 pb-28">
      <header className="rounded-b-[28px] bg-momo px-4 pb-14 pt-5 text-white md:px-6 md:pt-8">
        <div className="flex items-start justify-between gap-2">
          <div>
            <p className="text-sm text-white/90">Xin chào, bạn đang được Guardian bảo vệ</p>
            <h1 className="text-2xl font-bold">Tổng quan</h1>
          </div>
          {(summary?.sandbox ?? true) && <SandboxBadge />}
        </div>
        <div className="mt-4">
          <p className="text-sm text-white/90">Chi tiêu tháng này</p>
          {monthTotal === null && error ? (
            <p className="text-lg font-semibold">Chưa có dữ liệu</p>
          ) : monthTotal === null ? (
            <Skeleton className="mt-1 h-9 w-48 bg-white/30" />
          ) : (
            <p data-testid="month-total" className="text-3xl font-bold tracking-tight">
              {formatVnd(monthTotal)}
            </p>
          )}
        </div>
      </header>

      <div className="space-y-3 px-4 md:px-6">
        <nav aria-label="Thao tác nhanh" className={`-mt-10 grid gap-2 md:max-w-xl ${demo ? "grid-cols-4" : "grid-cols-3"}`}>
          <ActionLink to="/transfer" icon={<SendIcon className="h-5 w-5" />}>
            Chuyển tiền
          </ActionLink>
          <ActionButton testId="quick-scan" onClick={() => openPopup()} icon={<ScanIcon className="h-5 w-5" />}>
            Kiểm tra tin
          </ActionButton>
          <ActionButton testId="quick-split" onClick={() => openPopup("SPLIT_BILL")} icon={<SplitIcon className="h-5 w-5" />}>
            Chia hóa đơn
          </ActionButton>
          {demo && (
          <ActionLink to="/demo" icon={<FlaskIcon className="h-5 w-5" />}>
            Kịch bản demo
          </ActionLink>
          )}
        </nav>

        {error && <ErrorState message={error} onRetry={retry} />}
        {!summary && !error && <DashboardSkeleton />}

        {/* Tablet and desktop: two balanced columns, reading order stays top to bottom (Req 40.3). */}
        <div className="md:columns-2 md:gap-4 [&>*]:mb-3 [&>*]:break-inside-avoid md:[&>*]:mb-4">
          <ShieldCard stats={stats} onCheck={() => openPopup()} />
          {summary && (
            <>
              <SpendingChart data={summary.spending_by_category} />
              <BudgetList budgets={summary.budgets} />
              <AlertsList alerts={summary.alerts} bills={summary.bills} subscriptions={summary.subscriptions} />
              <RecentTransactions transactions={summary.recent_transactions} />
              <BillsAndSubscriptions bills={summary.bills} subscriptions={summary.subscriptions} />
            </>
          )}
        </div>
      </div>
    </main>
  );
}
