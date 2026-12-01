import { useId, useState } from "react";
import type { CaptureSource } from "./conversation";
export interface ReadInfo {
  /** `screenshot` = text read by OCR; `screenshot-qr` = a QR code decoded from the screenshot. */
  source: CaptureSource | "screenshot" | "screenshot-qr";
  messages: string[];
}
export function readSummaryText(info: ReadInfo): string {
  const n = info.messages.length;
  if (info.source === "screenshot") return "Guardian đã đọc chữ từ ảnh màn hình";
  if (info.source === "screenshot-qr") return "Guardian đã đọc mã QR từ ảnh màn hình";
  if (info.source === "panel") return `Guardian đã đọc ${n} tin nhắn trong khung chat`;
  if (info.source === "selection") return "Guardian đã đọc đoạn bạn đã chọn";
  return `Guardian đã đọc ${n} đoạn văn bản đang hiển thị trên trang`;
}
/**
 * Tells the user what was read and lets them review it. The list is rendered from the strings
 * captured locally; opening it makes no request.
 */
export default function ReadSummary({ info }: { info: ReadInfo }) {
  const [open, setOpen] = useState(false);
  const listId = useId();
  return (
    <div data-testid="read-summary" className="mb-3 rounded-btn border border-line bg-canvas px-3 py-1 text-sm text-ink-muted">
      <p data-testid="read-summary-text" className="pt-2 font-medium text-ink">
        {readSummaryText(info)}
      </p>
      <button
        type="button"
        data-testid="read-toggle"
        aria-expanded={open}
        aria-controls={listId}
        onClick={() => setOpen((v) => !v)}
        className="-mx-2 inline-flex min-h-touch items-center rounded-btn px-2 font-semibold text-momo hover:bg-momo-tint"
      >
        {open ? "Ẩn nội dung đã đọc" : "Xem nội dung đã đọc"}
      </button>
      {open && (
        <ol
          id={listId}
          data-testid="read-list"
          className="mt-2 max-h-40 space-y-1 overflow-y-auto border-t border-line pt-2"
        >
          {info.messages.map((m, i) => (
            <li key={i} className="whitespace-pre-wrap break-words rounded-lg bg-white px-2 py-1 text-ink">
              {m}
            </li>
          ))}
        </ol>
      )}
    </div>
  );
}