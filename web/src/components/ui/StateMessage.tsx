import type { ReactNode } from "react";
import Button from "./Button";

export const OFFLINE_MESSAGE_VI =
  "Không kết nối được tới máy chủ Guardian. Bạn kiểm tra mạng rồi thử lại nhé.";

/** Error banner with an optional retry action (Req 40.3). */
export function ErrorState({
  message = OFFLINE_MESSAGE_VI,
  onRetry,
  className = "",
}: {
  message?: string;
  onRetry?: () => void;
  className?: string;
}) {
  return (
    <div
      role="alert"
      data-testid="error-state"
      className={`flex flex-col gap-3 rounded-card border border-red-300 bg-red-50 p-4 text-red-800 ${className}`}
    >
      <p className="text-base font-medium">{message}</p>
      {onRetry && (
        <Button variant="danger" onClick={onRetry} className="self-start">
          Thử lại
        </Button>
      )}
    </div>
  );
}

/** Neutral empty state. */
export function EmptyState({ children }: { children: ReactNode }) {
  return (
    <p data-testid="empty-state" className="rounded-btn bg-slate-50 p-3 text-sm text-slate-600">
      {children}
    </p>
  );
}
