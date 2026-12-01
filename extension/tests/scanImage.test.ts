import { describe, expect, it, vi } from "vitest";
import { isReadable, normalizeOcrText, scanImage, type ScanDeps } from "../src/offscreen/scanImage";
import { isOffscreenProgress, isOffscreenScanRequest } from "../src/shared/offscreen";

const pixels = { data: new Uint8ClampedArray(4), width: 1, height: 1 };

function deps(overrides: Partial<ScanDeps> = {}): ScanDeps {
  return {
    loadImage: vi.fn(async () => ({ pixels, ocrInput: "canvas" })),
    decodeQr: vi.fn(() => null),
    recognize: vi.fn(async () => ""),
    ...overrides,
  };
}

describe("scanImage routing", () => {
  it("returns the QR payload and skips OCR when jsQR finds a code", async () => {
    const d = deps({ decodeQr: vi.fn(() => "000201010212") });
    expect(await scanImage("data:x", d)).toEqual({ ok: true, kind: "qr", payload: "000201010212" });
    expect(d.recognize).not.toHaveBeenCalled();
  });

  it("falls back to OCR text when there is no QR, and reports progress", async () => {
    const onProgress = vi.fn();
    const d = deps({
      recognize: vi.fn(async (_input, report) => {
        report(50);
        return "  Chuyển   khoản\r\n\r\n  STK 0123456789  ";
      }),
    });
    expect(await scanImage("data:x", d, onProgress)).toEqual({
      ok: true,
      kind: "text",
      text: "Chuyển khoản\nSTK 0123456789",
    });
    expect(onProgress).toHaveBeenCalledWith(50);
    expect(d.recognize).toHaveBeenCalledWith("canvas", expect.any(Function));
  });

  it("returns kind none for empty or noise-only OCR output", async () => {
    expect(await scanImage("data:x", deps({ recognize: vi.fn(async () => " \n .. ~ \n") }))).toEqual({ ok: true, kind: "none" });
  });

  it("treats a QR decoder crash like no QR", async () => {
    const d = deps({
      decodeQr: vi.fn(() => {
        throw new Error("boom");
      }),
      recognize: vi.fn(async () => "Bạn đã trúng thưởng 50 triệu"),
    });
    expect(await scanImage("data:x", d)).toMatchObject({ ok: true, kind: "text" });
  });

  it("reports image and OCR failures without throwing", async () => {
    expect(await scanImage("data:x", deps({ loadImage: vi.fn(async () => Promise.reject(new Error("x"))) }))).toEqual({
      ok: false,
      reason: "image-failed",
    });
    expect(await scanImage("data:x", deps({ recognize: vi.fn(async () => Promise.reject(new Error("x"))) }))).toEqual({
      ok: false,
      reason: "ocr-failed",
    });
  });
});

describe("helpers", () => {
  it("normalizes OCR text and judges readability", () => {
    expect(normalizeOcrText("a  b\r\n\r\n c ")).toBe("a b\nc");
    expect(isReadable("Chuyển khoản")).toBe(true);
    expect(isReadable("| - .")).toBe(false);
  });
  it("validates protocol messages", () => {
    expect(isOffscreenScanRequest({ target: "offscreen", type: "scan-image", id: "1", dataUrl: "d" })).toBe(true);
    expect(isOffscreenScanRequest({ target: "background", type: "scan-image", id: "1", dataUrl: "d" })).toBe(false);
    expect(isOffscreenProgress({ target: "background", type: "scan-progress", id: "1", percent: 3 })).toBe(true);
    expect(isOffscreenProgress({ target: "background", type: "scan-progress", id: "1" })).toBe(false);
  });
});
