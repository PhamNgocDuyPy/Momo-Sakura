import type { ScanImageResult } from "../shared/offscreen";

/** Pixel data handed to the QR decoder. */
export interface Pixels {
  data: Uint8ClampedArray;
  width: number;
  height: number;
}

/** Everything that touches the browser or a library, injected so the routing can be unit tested. */
export interface ScanDeps {
  /** Decodes the data URL into pixels (for jsQR) and an OCR input. */
  loadImage: (dataUrl: string) => Promise<{ pixels: Pixels; ocrInput: unknown }>;
  /** jsQR: returns the QR payload or null. */
  decodeQr: (pixels: Pixels) => string | null;
  /** tesseract.js `vie`: returns recognized text; reports progress 0-100. */
  recognize: (ocrInput: unknown, onProgress: (percent: number) => void) => Promise<string>;
}

/** Minimum number of letters/digits for OCR output to count as "something was read". */
export const MIN_READABLE_CHARS = 6;

export function normalizeOcrText(raw: string): string {
  return raw
    .replace(/\r/g, "")
    .split("\n")
    .map((l) => l.replace(/[ \t]+/g, " ").trim())
    .filter((l) => l.length > 0)
    .join("\n");
}

export function isReadable(text: string): boolean {
  return (text.match(/[\p{L}\p{N}]/gu) ?? []).length >= MIN_READABLE_CHARS;
}

/**
 * QR first (cheap, and a QR is the strongest signal); OCR only when no QR was found.
 * Never throws: failures come back as `{ ok: false }`.
 */
export async function scanImage(
  dataUrl: string,
  deps: ScanDeps,
  onProgress: (percent: number) => void = () => {},
): Promise<ScanImageResult> {
  let loaded: Awaited<ReturnType<ScanDeps["loadImage"]>>;
  try {
    loaded = await deps.loadImage(dataUrl);
  } catch {
    return { ok: false, reason: "image-failed" };
  }
  try {
    const payload = deps.decodeQr(loaded.pixels);
    if (payload && payload.trim()) return { ok: true, kind: "qr", payload };
  } catch {
    // A decoder failure is the same as "no QR": fall through to OCR.
  }
  try {
    const text = normalizeOcrText(await deps.recognize(loaded.ocrInput, onProgress));
    return isReadable(text) ? { ok: true, kind: "text", text } : { ok: true, kind: "none" };
  } catch {
    return { ok: false, reason: "ocr-failed" };
  }
}
