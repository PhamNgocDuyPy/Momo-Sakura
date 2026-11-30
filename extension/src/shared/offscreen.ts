// Message protocol between the service worker and the offscreen document that runs OCR and QR
// decoding. The screenshot (data URL) goes service worker -> offscreen document inside the browser
// only; nothing here is ever sent over the network.

export const OFFSCREEN_PATH = "offscreen.html";
/** Folder (inside dist) with the bundled tesseract worker, core and language data. */
export const TESSERACT_DIR = "tesseract";

/** Service worker -> offscreen document. */
export interface OffscreenScanRequest {
  target: "offscreen";
  type: "scan-image";
  /** Correlates progress messages with the request. */
  id: string;
  dataUrl: string;
}

/** Offscreen document -> service worker, while OCR runs. `percent` is 0-100. */
export interface OffscreenProgress {
  target: "background";
  type: "scan-progress";
  id: string;
  percent: number;
}

export type ScanImageResult =
  | { ok: true; kind: "qr"; payload: string }
  | { ok: true; kind: "text"; text: string }
  | { ok: true; kind: "none" }
  | { ok: false; reason: "ocr-failed" | "image-failed" };

export function isOffscreenScanRequest(m: unknown): m is OffscreenScanRequest {
  if (typeof m !== "object" || m === null) return false;
  const r = m as Record<string, unknown>;
  return r.target === "offscreen" && r.type === "scan-image" && typeof r.id === "string" && typeof r.dataUrl === "string";
}

export function isOffscreenProgress(m: unknown): m is OffscreenProgress {
  if (typeof m !== "object" || m === null) return false;
  const r = m as Record<string, unknown>;
  return (
    r.target === "background" && r.type === "scan-progress" && typeof r.id === "string" && typeof r.percent === "number"
  );
}
