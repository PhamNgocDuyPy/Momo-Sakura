// Screenshot scan (Requirement 39). Runs only after a user action:
//   captureVisibleTab -> offscreen document (jsQR + tesseract.js "vie", all bundled) -> Flow B.
// A QR wins over text. The screenshot never leaves the browser; the only network call is the
// Flow B check that `runCheck` already makes, carrying the decoded QR payload or the OCR text.
import {
  OFFSCREEN_PATH,
  isOffscreenProgress,
  type OffscreenScanRequest,
  type ScanImageResult,
} from "../shared/offscreen";
import { SCAN_PORT_NAME, type ScanMessage } from "../shared/types";
import { MAX_QR_CHARS, MAX_TEXT_CHARS, runCheck } from "./check";

/** Max time for jsQR + OCR in the offscreen document. */
export const OCR_TIMEOUT_MS = 30_000;
export const MSG_SCAN_NO_PERMISSION =
  "Guardian chưa được phép chụp màn hình từ bong bóng. Hãy nhấn Alt+Shift+G hoặc bấm chuột phải vào trang và chọn \"Quét ảnh màn hình\". Để quét bằng nút trong trang, hãy cấp quyền trong Cài đặt của tiện ích.";
export const MSG_SCAN_CAPTURE_FAILED =
  "Không chụp được màn hình của tab này. Trang trình duyệt nội bộ hoặc trang chặn chụp thì Guardian không quét được.";
export const MSG_SCAN_NOTHING =
  "Guardian không đọc được chữ hay mã QR nào trong ảnh màn hình. Hãy để nội dung hiện rõ trên màn hình rồi thử lại.";
export const MSG_SCAN_OCR_FAILED = "Guardian không đọc được chữ từ ảnh màn hình. Vui lòng thử lại.";
export const MSG_SCAN_TIMEOUT = "Đọc chữ từ ảnh màn hình quá lâu (hơn 30 giây). Vui lòng thử lại.";

export type ScanPost = (message: ScanMessage) => void;

let inFlight = 0;

class ScanTimeout extends Error {}

async function hasOffscreenDocument(): Promise<boolean> {
  const contexts = await chrome.runtime.getContexts({ contextTypes: ["OFFSCREEN_DOCUMENT" as chrome.runtime.ContextType] });
  return contexts.length > 0;
}

async function ensureOffscreenDocument(): Promise<void> {
  if (await hasOffscreenDocument()) return;
  await chrome.offscreen.createDocument({
    url: OFFSCREEN_PATH,
    reasons: ["WORKERS" as chrome.offscreen.Reason],
    justification: "Đọc chữ và mã QR từ ảnh màn hình ngay trên máy bằng tesseract.js và jsQR.",
  });
}

async function closeOffscreenDocument(): Promise<void> {
  try {
    if (await hasOffscreenDocument()) await chrome.offscreen.closeDocument();
  } catch {
    // Already closed.
  }
}

function sendToOffscreen(request: OffscreenScanRequest): Promise<ScanImageResult> {
  return chrome.runtime.sendMessage(request) as Promise<ScanImageResult>;
}

/** Sends the image to the offscreen document, forwarding OCR progress, within `OCR_TIMEOUT_MS`. */
async function readImage(
  dataUrl: string,
  onPercent: (percent: number) => void,
  signal?: AbortSignal,
): Promise<ScanImageResult> {
  const id = crypto.randomUUID();
  const onMessage = (message: unknown): void => {
    if (isOffscreenProgress(message) && message.id === id) onPercent(message.percent);
  };
  chrome.runtime.onMessage.addListener(onMessage);
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    await ensureOffscreenDocument();
    const timeout = new Promise<never>((_, reject) => {
      timer = setTimeout(() => reject(new ScanTimeout()), OCR_TIMEOUT_MS);
    });
    const aborted = new Promise<never>((_, reject) => {
      signal?.addEventListener("abort", () => reject(new DOMException("Aborted", "AbortError")));
    });
    const result = await Promise.race([
      sendToOffscreen({ target: "offscreen", type: "scan-image", id, dataUrl }),
      timeout,
      aborted,
    ]);
    return result ?? { ok: false, reason: "ocr-failed" };
  } finally {
    clearTimeout(timer);
    chrome.runtime.onMessage.removeListener(onMessage);
  }
}

async function capture(windowId: number | undefined): Promise<string> {
  const options: chrome.extensionTypes.ImageDetails = { format: "png" };
  return windowId === undefined
    ? chrome.tabs.captureVisibleTab(options)
    : chrome.tabs.captureVisibleTab(windowId, options);
}

/**
 * Captures the visible tab, reads it locally and forwards the result to Flow B. Every failure ends
 * in one `error` message; a verdict is only ever posted by `runCheck`.
 */
export async function runScreenshotScan(
  windowId: number | undefined,
  post: ScanPost,
  signal?: AbortSignal,
): Promise<void> {
  post({ type: "scan-progress", step: "capture" });
  let dataUrl: string;
  try {
    dataUrl = await capture(windowId);
  } catch (err) {
    const text = err instanceof Error ? err.message : String(err);
    post({
      type: "error",
      message_vi: /all_urls|activeTab|permission/i.test(text) ? MSG_SCAN_NO_PERMISSION : MSG_SCAN_CAPTURE_FAILED,
    });
    return;
  }
  if (signal?.aborted) return;
  post({ type: "scan-captured" });
  post({ type: "scan-progress", step: "read", percent: 0 });
  inFlight += 1;
  let result: ScanImageResult;
  try {
    result = await readImage(dataUrl, (percent) => post({ type: "scan-progress", step: "read", percent }), signal);
  } catch (err) {
    if (signal?.aborted) return;
    post({ type: "error", message_vi: err instanceof ScanTimeout ? MSG_SCAN_TIMEOUT : MSG_SCAN_OCR_FAILED });
    return;
  } finally {
    inFlight -= 1;
    // Closing also stops a worker stuck in OCR. Skip it while another scan still uses the document.
    if (inFlight === 0) await closeOffscreenDocument();
  }
  dataUrl = ""; // drop our reference to the image as early as possible
  if (signal?.aborted) return;
  if (!result.ok) {
    post({ type: "error", message_vi: MSG_SCAN_OCR_FAILED });
    return;
  }
  if (result.kind === "none") {
    post({ type: "error", message_vi: MSG_SCAN_NOTHING });
    return;
  }
  if (result.kind === "qr") {
    post({ type: "scan-read", kind: "qr", text: result.payload });
    post({ type: "scan-progress", step: "check" });
    // Payloads over the backend limit are not a VietQR; send them as text so the check still runs.
    await runCheck(
      result.payload.length <= MAX_QR_CHARS
        ? { origin: "QR_IMAGE", qr_payload: result.payload }
        : { origin: "QR_IMAGE", text: result.payload.slice(0, MAX_TEXT_CHARS) },
      post,
      signal,
    );
    return;
  }
  post({ type: "scan-read", kind: "text", text: result.text });
  post({ type: "scan-progress", step: "check" });
  await runCheck({ origin: "OCR", text: result.text.slice(-MAX_TEXT_CHARS) }, post, signal);
}

/** Handles one `guardian-scan` port: one scan per port, cancelled when the port disconnects. */
export function handleScanPort(port: chrome.runtime.Port): void {
  if (port.name !== SCAN_PORT_NAME) return;
  const ctrl = new AbortController();
  let started = false;
  const post: ScanPost = (message) => {
    if (ctrl.signal.aborted) return;
    try {
      port.postMessage(message);
    } catch {
      ctrl.abort();
    }
  };
  port.onDisconnect.addListener(() => ctrl.abort());
  port.onMessage.addListener((message: unknown) => {
    if (started) return;
    if ((message as { type?: unknown } | null)?.type !== "scan") return;
    started = true;
    void runScreenshotScan(port.sender?.tab?.windowId, post, ctrl.signal);
  });
}
