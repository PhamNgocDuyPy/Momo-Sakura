import { act, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import App, { CAPTURE_DELAY_MS } from "../src/content/App";
import Overlay from "../src/content/Overlay";
import { SCREENSHOT_STEPS } from "../src/content/ScanAnimation";
import { handleCheckPort } from "../src/background/check";
import { installChromeStorage, makeFakePort, makeResponse, type FakePort } from "./helpers";

// framer-motion reads prefers-reduced-motion once per process, so the hook is switched here.
const motion = vi.hoisted(() => ({ reduced: false }));
vi.mock("framer-motion", async (importOriginal) => ({
  ...(await importOriginal<typeof import("framer-motion")>()),
  useReducedMotion: () => motion.reduced,
}));

let port: FakePort;
let runtimeListeners: ((m: unknown) => void)[];
let connect: ReturnType<typeof vi.fn>;

beforeEach(() => {
  installChromeStorage();
  port = makeFakePort("guardian-scan");
  runtimeListeners = [];
  connect = vi.fn(() => port);
  const g = globalThis as unknown as { chrome: Record<string, unknown> };
  g.chrome = {
    ...g.chrome,
    runtime: {
      connect,
      onMessage: {
        addListener: (f: (m: unknown) => void) => void runtimeListeners.push(f),
        removeListener: (f: (m: unknown) => void) => void (runtimeListeners = runtimeListeners.filter((x) => x !== f)),
      },
    },
  };
});
afterEach(() => {
  vi.useRealTimers();
  document.documentElement.querySelectorAll("momo-guardian-root").forEach((n) => n.remove());
});

const back = (m: unknown): void => void act(() => port.receiveFromBackground(m));

describe("screenshot scan in the content script", () => {
  it("starts from the bubble's 'Quét ảnh màn hình' button, hides Guardian for the capture, then shows progress", async () => {
    vi.useFakeTimers();
    const host = document.createElement("momo-guardian-root");
    document.documentElement.append(host);
    render(<App />);
    fireEvent.click(screen.getByTestId("guardian-scan-button"));
    expect(host.style.visibility).toBe("hidden");
    expect(connect).not.toHaveBeenCalled(); // waits so the page repaints without Guardian
    await act(async () => void vi.advanceTimersByTime(CAPTURE_DELAY_MS + 1));
    expect(connect).toHaveBeenCalledWith({ name: "guardian-scan" });
    expect(port.postMessage).toHaveBeenCalledWith({ type: "scan" });

    back({ type: "scan-captured" });
    expect(host.style.visibility).toBe("");
    expect(screen.getByTestId("scan-headline")).toHaveTextContent("Đang chụp màn hình");
    SCREENSHOT_STEPS.forEach((label) => expect(screen.getByTestId("scan-steps")).toHaveTextContent(label));

    back({ type: "scan-progress", step: "read", percent: 45 });
    expect(screen.getByTestId("scan-headline")).toHaveTextContent("45%");
    expect(screen.getByTestId("ocr-progress")).toHaveAttribute("aria-valuenow", "45");
    const states = Array.from(screen.getByTestId("scan-steps").querySelectorAll("li")).map((li) => li.dataset.stepState);
    expect(states).toEqual(["done", "active", "todo"]);
  });

  it("shows the OCR text in the read summary and the name confirmation note on the result", async () => {
    render(<App />);
    fireEvent.click(screen.getByTestId("guardian-scan-button"));
    await act(async () => void (await new Promise((r) => setTimeout(r, CAPTURE_DELAY_MS + 20))));
    back({ type: "scan-read", kind: "text", text: "STK 0123456789 Vietcombank" });
    back({ type: "scan-progress", step: "check" });
    expect(screen.getByTestId("read-summary-text")).toHaveTextContent("Guardian đã đọc chữ từ ảnh màn hình");
    fireEvent.click(screen.getByTestId("read-toggle"));
    expect(screen.getByTestId("read-toggle")).toHaveTextContent("Ẩn nội dung đã đọc");
    expect(screen.getByTestId("read-list")).toHaveTextContent("STK 0123456789 Vietcombank");
    back({
      type: "final",
      response: makeResponse({
        name_confirmation: { pending_id: "p1" },
        verdict: {
          decision_tier: "SOFT_FRICTION",
          reason_codes: ["RC_OCR_ACCOUNT_NEEDS_CONFIRM"],
          evidence_bullets: ["Số tài khoản được đọc từ ảnh."],
          system2_check_questions: [],
          cooling_off_seconds: 0,
        },
      }),
    });
    expect(await screen.findByTestId("name-confirmation-note")).toHaveTextContent("xác nhận tên người nhận");
    expect(screen.getByTestId("open-guardian")).toBeInTheDocument();
    expect(screen.getByTestId("tier-label")).toHaveTextContent("Cần kiểm tra thêm trước khi chuyển");
  });

  it("labels a decoded QR in the read summary", async () => {
    render(<App />);
    fireEvent.click(screen.getByTestId("guardian-scan-button"));
    await act(async () => void (await new Promise((r) => setTimeout(r, CAPTURE_DELAY_MS + 20))));
    back({ type: "scan-read", kind: "qr", text: "000201" });
    expect(screen.getByTestId("read-summary-text")).toHaveTextContent("Guardian đã đọc mã QR từ ảnh màn hình");
  });

  it("shows the Vietnamese error with a retry button and never a verdict", async () => {
    const message = "Guardian không đọc được chữ hay mã QR nào trong ảnh màn hình.";
    render(<App />);
    fireEvent.click(screen.getByTestId("guardian-scan-button"));
    await act(async () => void (await new Promise((r) => setTimeout(r, CAPTURE_DELAY_MS + 20))));
    back({ type: "error", message_vi: message });
    expect(screen.getByTestId("error-message")).toHaveTextContent(message);
    expect(screen.queryByTestId("result-panel")).toBeNull();
    expect(document.body.textContent).not.toMatch(/Chưa thấy dấu hiệu bất thường/);
    expect(screen.getByTestId("error-retry")).toBeInTheDocument();
  });

  it("starts the scan when the service worker sends a screenshot trigger (menu, shortcut, toolbar)", async () => {
    render(<App />);
    act(() => runtimeListeners.forEach((f) => f({ type: "guardian-trigger", mode: "screenshot" })));
    expect(screen.getByTestId("scan-animation")).toBeInTheDocument();
    await act(async () => void (await new Promise((r) => setTimeout(r, CAPTURE_DELAY_MS + 20))));
    expect(port.postMessage).toHaveBeenCalledWith({ type: "scan" });
  });

  it("cancelling during the capture delay never opens the port and shows Guardian again", async () => {
    vi.useFakeTimers();
    const host = document.createElement("momo-guardian-root");
    document.documentElement.append(host);
    render(<App />);
    fireEvent.click(screen.getByTestId("guardian-scan-button"));
    fireEvent.click(screen.getByTestId("overlay-close"));
    await act(async () => void vi.advanceTimersByTime(CAPTURE_DELAY_MS * 2));
    expect(connect).not.toHaveBeenCalled();
    expect(host.style.visibility).toBe("");
  });
});

describe("content scripts cannot claim scan origins", () => {
  it("handleCheckPort rejects OCR and QR_IMAGE requests", () => {
    for (const origin of ["OCR", "QR_IMAGE"]) {
      const p = makeFakePort("guardian-check");
      handleCheckPort(p as unknown as chrome.runtime.Port);
      p.receive({ type: "check", text: "x", origin });
      expect(p.sent()).toEqual([{ type: "error", message_vi: "Yêu cầu kiểm tra không hợp lệ." }]);
    }
  });
});

describe("Overlay keyboard focus trap", () => {
  it("moves focus into the dialog, wraps Tab / Shift+Tab inside it and restores focus on close", () => {
    const outside = document.createElement("button");
    document.body.append(outside);
    outside.focus();
    const onClose = vi.fn();
    const { rerender } = render(
      <Overlay state={{ phase: "error", message: "Lỗi" }} webUrl="http://localhost:5173" onClose={onClose} onRetry={() => {}} />,
    );
    const dialog = screen.getByRole("dialog");
    expect(document.activeElement).toBe(dialog);
    const buttons = Array.from(dialog.querySelectorAll<HTMLElement>("button"));
    const first = buttons[0]!;
    const last = buttons.at(-1)!;
    last.focus();
    fireEvent.keyDown(window, { key: "Tab" });
    expect(document.activeElement).toBe(first);
    fireEvent.keyDown(window, { key: "Tab", shiftKey: true });
    expect(document.activeElement).toBe(last);
    rerender(<Overlay state={{ phase: "idle" }} webUrl="http://localhost:5173" onClose={onClose} />);
    return new Promise<void>((resolve) =>
      setTimeout(() => {
        expect(document.activeElement).toBe(outside);
        outside.remove();
        resolve();
      }, 400),
    );
  });
});

describe("ScanAnimation reduced motion", () => {
  it("renders a static state (no rotating sweep, rings or page scan line) when prefers-reduced-motion is set", () => {
    motion.reduced = true;
    try {
      render(<Overlay state={{ phase: "scanning", charCount: 5 }} webUrl="http://x" onClose={() => {}} />);
      expect(screen.getByTestId("scan-animation")).toHaveAttribute("data-reduced-motion", "true");
      expect(screen.queryByTestId("page-scan-line")).toBeNull();
    } finally {
      motion.reduced = false;
    }
  });
  it("keeps the animation when motion is allowed", () => {
    render(<Overlay state={{ phase: "scanning", charCount: 5 }} webUrl="http://x" onClose={() => {}} />);
    expect(screen.getByTestId("scan-animation")).toHaveAttribute("data-reduced-motion", "false");
    expect(screen.getByTestId("page-scan-line")).toBeInTheDocument();
  });
});