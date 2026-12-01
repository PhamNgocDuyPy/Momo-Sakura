import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  MSG_SCAN_CAPTURE_FAILED,
  MSG_SCAN_NOTHING,
  MSG_SCAN_NO_PERMISSION,
  MSG_SCAN_OCR_FAILED,
  MSG_SCAN_TIMEOUT,
  OCR_TIMEOUT_MS,
  handleScanPort,
  runScreenshotScan,
} from "../src/background/scan";
import type { OffscreenProgress, OffscreenScanRequest, ScanImageResult } from "../src/shared/offscreen";
import type { ScanMessage } from "../src/shared/types";
import { finalLine, installChromeStorage, makeFakePort, makeResponse, ndjsonResponse, stage2Line } from "./helpers";

const fetchMock = vi.fn();
const DATA_URL = "data:image/png;base64,AAAA";

interface Env {
  capture: ReturnType<typeof vi.fn>;
  createDocument: ReturnType<typeof vi.fn>;
  closeDocument: ReturnType<typeof vi.fn>;
  sendMessage: ReturnType<typeof vi.fn>;
  listeners: ((m: unknown) => void)[];
}
let env: Env;
let docOpen: boolean;

function installChrome(): void {
  installChromeStorage();
  docOpen = false;
  const listeners: ((m: unknown) => void)[] = [];
  env = {
    capture: vi.fn(async () => DATA_URL),
    createDocument: vi.fn(async () => void (docOpen = true)),
    closeDocument: vi.fn(async () => void (docOpen = false)),
    sendMessage: vi.fn(async (): Promise<ScanImageResult> => ({ ok: true, kind: "none" })),
    listeners,
  };
  const g = globalThis as unknown as { chrome: Record<string, unknown> };
  g.chrome = {
    ...g.chrome,
    tabs: { captureVisibleTab: env.capture },
    offscreen: { createDocument: env.createDocument, closeDocument: env.closeDocument },
    runtime: {
      getContexts: vi.fn(async () => (docOpen ? [{ contextType: "OFFSCREEN_DOCUMENT" }] : [])),
      sendMessage: env.sendMessage,
      onMessage: {
        addListener: (f: (m: unknown) => void) => void listeners.push(f),
        removeListener: (f: (m: unknown) => void) => void listeners.splice(listeners.indexOf(f), 1),
      },
    },
  };
}

function collect(): { msgs: ScanMessage[]; post: (m: ScanMessage) => void } {
  const msgs: ScanMessage[] = [];
  return { msgs, post: (m) => void msgs.push(m) };
}
const errors = (msgs: ScanMessage[]): string[] => msgs.flatMap((m) => (m.type === "error" ? [m.message_vi] : []));
const lastBody = (): { content: Record<string, unknown> } =>
  JSON.parse((fetchMock.mock.calls.at(-1)?.[1] as RequestInit).body as string) as { content: Record<string, unknown> };

beforeEach(() => {
  installChrome();
  fetchMock.mockReset();
  fetchMock.mockImplementation(async () => ndjsonResponse([stage2Line("SOFT_FRICTION", false), finalLine(makeResponse())]));
  vi.stubGlobal("fetch", fetchMock);
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe("runScreenshotScan routing", () => {
  it("sends a QR payload with origin QR_IMAGE and no text", async () => {
    env.sendMessage.mockResolvedValue({ ok: true, kind: "qr", payload: "00020101021238570010A000000727" });
    const { msgs, post } = collect();
    await runScreenshotScan(3, post);
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(lastBody().content).toEqual({ origin: "QR_IMAGE", qr_payload: "00020101021238570010A000000727" });
    expect(msgs.find((m) => m.type === "scan-read")).toEqual({
      type: "scan-read",
      kind: "qr",
      text: "00020101021238570010A000000727",
    });
    expect(msgs.at(-1)?.type).toBe("final");
  });

  it("sends OCR text with origin OCR when there is no QR", async () => {
    env.sendMessage.mockResolvedValue({ ok: true, kind: "text", text: "Chuyển khoản STK 0123456789 Vietcombank" });
    const { msgs, post } = collect();
    await runScreenshotScan(3, post);
    expect(lastBody().content).toEqual({ origin: "OCR", text: "Chuyển khoản STK 0123456789 Vietcombank" });
    expect(msgs.find((m) => m.type === "scan-read")).toMatchObject({ kind: "text" });
    expect(msgs.at(-1)?.type).toBe("final");
  });

  it("forwards name_confirmation from the backend so the UI can ask for the recipient name", async () => {
    env.sendMessage.mockResolvedValue({ ok: true, kind: "text", text: "STK 0123456789 Vietcombank" });
    fetchMock.mockImplementation(async () =>
      ndjsonResponse([finalLine(makeResponse({ name_confirmation: { pending_id: "p1", display_name: null } }))]),
    );
    const { msgs, post } = collect();
    await runScreenshotScan(3, post);
    const final = msgs.find((m) => m.type === "final");
    expect(final && "response" in final && final.response.name_confirmation?.pending_id).toBe("p1");
  });

  it("reports capture, read and check steps in order", async () => {
    env.sendMessage.mockResolvedValue({ ok: true, kind: "text", text: "Chuyển khoản gấp cho tôi" });
    const { msgs, post } = collect();
    await runScreenshotScan(3, post);
    const steps = msgs.flatMap((m) => (m.type === "scan-progress" ? [m.step] : []));
    expect(steps[0]).toBe("capture");
    expect(steps).toContain("read");
    expect(steps.at(-1)).toBe("check");
    expect(msgs.map((m) => m.type).indexOf("scan-captured")).toBeLessThan(msgs.map((m) => m.type).indexOf("scan-read"));
  });
});

describe("errors never produce a verdict and never call the backend", () => {
  async function failing(setup: () => void, expected: string): Promise<void> {
    setup();
    const { msgs, post } = collect();
    await runScreenshotScan(3, post);
    expect(errors(msgs)).toEqual([expected]);
    expect(msgs.some((m) => m.type === "final" || m.type === "stage2")).toBe(false);
    expect(fetchMock).not.toHaveBeenCalled();
  }
  it("permission missing (no activeTab / <all_urls>)", () =>
    failing(
      () =>
        env.capture.mockRejectedValue(new Error("Either the '<all_urls>' or 'activeTab' permission is required.")),
      MSG_SCAN_NO_PERMISSION,
    ));
  it("other capture failure", () =>
    failing(() => env.capture.mockRejectedValue(new Error("Cannot access a chrome:// URL")), MSG_SCAN_CAPTURE_FAILED));
  it("nothing readable", () => failing(() => env.sendMessage.mockResolvedValue({ ok: true, kind: "none" }), MSG_SCAN_NOTHING));
  it("OCR failure", () =>
    failing(() => env.sendMessage.mockResolvedValue({ ok: false, reason: "ocr-failed" }), MSG_SCAN_OCR_FAILED));
  it("offscreen document unreachable", () =>
    failing(() => env.sendMessage.mockRejectedValue(new Error("Receiving end does not exist")), MSG_SCAN_OCR_FAILED));
  it("OCR timeout after 30 s", async () => {
    vi.useFakeTimers();
    env.sendMessage.mockImplementation(() => new Promise(() => {}));
    const { msgs, post } = collect();
    const done = runScreenshotScan(3, post);
    await vi.advanceTimersByTimeAsync(OCR_TIMEOUT_MS + 1);
    await done;
    expect(OCR_TIMEOUT_MS).toBe(30_000);
    expect(errors(msgs)).toEqual([MSG_SCAN_TIMEOUT]);
    expect(fetchMock).not.toHaveBeenCalled();
    expect(env.closeDocument).toHaveBeenCalled();
  });
  it("shows the backend failure as an error, not as a verdict", async () => {
    env.sendMessage.mockResolvedValue({ ok: true, kind: "text", text: "Chuyển khoản gấp cho tôi" });
    fetchMock.mockRejectedValue(new TypeError("Failed to fetch"));
    const { msgs, post } = collect();
    await runScreenshotScan(3, post);
    expect(errors(msgs)).toHaveLength(1);
    expect(msgs.some((m) => m.type === "final")).toBe(false);
  });
});

describe("offscreen message protocol and privacy", () => {
  it("creates the offscreen document (WORKERS), sends the image once and closes it afterwards", async () => {
    env.sendMessage.mockResolvedValue({ ok: true, kind: "none" });
    await runScreenshotScan(3, collect().post);
    expect(env.createDocument).toHaveBeenCalledWith(
      expect.objectContaining({ url: "offscreen.html", reasons: ["WORKERS"], justification: expect.any(String) }),
    );
    expect(env.sendMessage).toHaveBeenCalledTimes(1);
    const sent = env.sendMessage.mock.calls[0]![0] as OffscreenScanRequest;
    expect(sent).toMatchObject({ target: "offscreen", type: "scan-image", dataUrl: DATA_URL });
    expect(typeof sent.id).toBe("string");
    expect(env.closeDocument).toHaveBeenCalledTimes(1);
    expect(docOpen).toBe(false);
  });

  it("forwards OCR progress that carries the matching id and ignores others", async () => {
    env.sendMessage.mockImplementation(async (req: OffscreenScanRequest) => {
      const progress = (id: string, percent: number): OffscreenProgress => ({
        target: "background",
        type: "scan-progress",
        id,
        percent,
      });
      env.listeners.forEach((l) => l(progress(req.id, 42)));
      env.listeners.forEach((l) => l(progress("someone-else", 99)));
      env.listeners.forEach((l) => l({ type: "unrelated" }));
      return { ok: true, kind: "none" } satisfies ScanImageResult;
    });
    const { msgs, post } = collect();
    await runScreenshotScan(3, post);
    const percents = msgs.flatMap((m) => (m.type === "scan-progress" && m.step === "read" ? [m.percent] : []));
    expect(percents).toContain(42);
    expect(percents).not.toContain(99);
    expect(env.listeners).toHaveLength(0); // listener removed
  });

  it("makes no network request other than the backend Flow B check, and never sends the image", async () => {
    env.sendMessage.mockResolvedValue({ ok: true, kind: "text", text: "Chuyển khoản gấp cho tôi" });
    await runScreenshotScan(3, collect().post);
    expect(fetchMock).toHaveBeenCalledTimes(1);
    const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(url).toBe("http://localhost:8000/api/flow-b/check");
    expect(String(init.body)).not.toContain("data:image");
    expect(String(init.body)).not.toContain(DATA_URL);
  });

  it("uses the window id of the requesting tab when capturing", async () => {
    await runScreenshotScan(9, collect().post);
    expect(env.capture).toHaveBeenCalledWith(9, { format: "png" });
  });

  it("sends a QR payload over the backend limit as text, not truncated qr_payload", async () => {
    env.sendMessage.mockResolvedValue({ ok: true, kind: "qr", payload: "x".repeat(600) });
    await runScreenshotScan(3, collect().post);
    expect(lastBody().content).toEqual({ origin: "QR_IMAGE", text: "x".repeat(600) });
  });
});

describe("handleScanPort", () => {
  it("runs one scan per port and stays silent after the port disconnects", async () => {
    const port = makeFakePort("guardian-scan");
    (port as unknown as { sender: unknown }).sender = { tab: { windowId: 5 } };
    handleScanPort(port as unknown as chrome.runtime.Port);
    port.receive({ type: "scan" });
    port.receive({ type: "scan" });
    await vi.waitFor(() => expect(port.sent().some((m) => (m as { type: string }).type === "error")).toBe(true));
    expect(env.capture).toHaveBeenCalledTimes(1);
    expect(env.capture).toHaveBeenCalledWith(5, { format: "png" });
  });
  it("ignores other messages and other port names", () => {
    const port = makeFakePort("guardian-scan");
    handleScanPort(port as unknown as chrome.runtime.Port);
    port.receive({ type: "check", text: "x", origin: "OCR" });
    expect(env.capture).not.toHaveBeenCalled();
    const other = makeFakePort("other");
    handleScanPort(other as unknown as chrome.runtime.Port);
    other.receive({ type: "scan" });
    expect(env.capture).not.toHaveBeenCalled();
  });
});
