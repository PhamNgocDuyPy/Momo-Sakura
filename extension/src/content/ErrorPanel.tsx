import ActionBar from "./ActionBar";

interface Props {
  message: string;
  onRetry?: () => void;
  onClose: () => void;
}

/** Shown for any failure. It never shows a verdict, so it can never read as ALLOW. */
export default function ErrorPanel({ message, onRetry, onClose }: Props) {
  return (
    <section
      role="alert"
      data-testid="error-panel"
      className="rounded-card border-2 border-slate-300 bg-slate-50 p-4"
    >
      <div className="flex items-center gap-3">
        <span
          aria-hidden="true"
          className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-slate-600 text-lg font-bold text-white"
        >
          ?
        </span>
        <h2 className="text-lg font-bold leading-snug text-slate-900">Chưa kiểm tra được</h2>
      </div>
      <p data-testid="error-message" className="mt-3 text-base text-slate-800">
        {message}
      </p>
      <p className="mt-3 text-xs text-slate-600">
        Chưa có kết luận nào về nội dung này. Đừng chuyển tiền nếu bạn còn nghi ngờ.
      </p>
      <ActionBar>
        {onRetry && (
          <button type="button" onClick={onRetry} data-testid="error-retry" className="g-btn-primary">
            Thử lại
          </button>
        )}
        <button type="button" onClick={onClose} data-testid="error-close" className="g-btn-secondary">
          Đóng
        </button>
      </ActionBar>
    </section>
  );
}