// Harness page for scripts/screenshots.mjs: mounts the real content script UI (Shadow DOM, inlined CSS)
// on a fake chat page with a mocked `chrome` API and canned backend replies.
// Pick a state with ?scenario=...  (see SCENARIOS).
import css from "../../src/content/styles.css?inline";
import { mountGuardian } from "../../src/content/mountGuardian";
import { MSG_SCAN_NOTHING, MSG_SCAN_NO_PERMISSION } from "../../src/background/scan";
import { AUTO_PROTECT_KEY } from "../../src/shared/autoProtect";
import { STORAGE_KEYS } from "../../src/shared/settings";
import type { ScanMessage, TriggerMessage } from "../../src/shared/types";
import { CALM, OCR_TEXT, QR_TEXT, response, stage2 } from "./fixtures";

export const SCENARIOS = [
  "idle",
  "autoprotect",
  "text-scanning",
  "stage2-hard",
  "allow",
  "soft",
  "hard",
  "calm",
  "error",
  "scan-ocr",
  "scan-soft",
  "scan-qr-hard",
  "scan-permission",
  "scan-nothing",
] as const;
type Scenario = (typeof SCENARIOS)[number];

const params = new URLSearchParams(location.search);
const scenario = (params.get("scenario") ?? "idle") as Scenario;

const storage: Record<string, unknown> = {
  [STORAGE_KEYS.webUrl]: "http://localhost:5173",
  [STORAGE_KEYS.bubble]: { x: 2000, y: 360 }, // snaps to the right edge
};
if (scenario === "autoprotect") storage[AUTO_PROTECT_KEY] = { [location.hostname]: true };

type Listener = (m: unknown) => void;
const runtimeListeners: Listener[] = [];

function scanScript(post: (m: ScanMessage) => void): void {
  const at = (ms: number, m: ScanMessage): void => void setTimeout(() => post(m), ms);
  at(10, { type: "scan-progress", step: "capture" });
  if (scenario === "scan-permission") return at(40, { type: "error", message_vi: MSG_SCAN_NO_PERMISSION });
  at(40, { type: "scan-captured" });
  at(60, { type: "scan-progress", step: "read", percent: 0 });
  at(80, { type: "scan-progress", step: "read", percent: 45 });
  if (scenario === "scan-ocr") return; // stays on the OCR step
  if (scenario === "scan-nothing") return at(120, { type: "error", message_vi: MSG_SCAN_NOTHING });
  const qr = scenario === "scan-qr-hard";
  at(140, { type: "scan-read", kind: qr ? "qr" : "text", text: qr ? QR_TEXT : OCR_TEXT });
  at(150, { type: "scan-progress", step: "check" });
  if (qr) {
    at(200, { type: "stage2", event: stage2("HARD_HOLD", true) });
    at(300, { type: "final", response: response("HARD_HOLD") });
  } else {
    at(300, { type: "final", response: response("SOFT_FRICTION", { name_confirmation: { pending_id: "p1" } }) });
  }
}

function checkScript(post: (m: ScanMessage) => void): void {
  const at = (ms: number, m: ScanMessage): void => void setTimeout(() => post(m), ms);
  switch (scenario) {
    case "text-scanning":
      return;
    case "stage2-hard":
      return at(60, { type: "stage2", event: stage2("HARD_HOLD", true) });
    case "error":
      return at(60, { type: "error", message_vi: "Không kết nối được tới MoMo Guardian (http://localhost:8000). Hãy kiểm tra backend đang chạy rồi thử lại." });
    case "allow":
      return at(80, { type: "final", response: response("ALLOW") });
    case "soft":
      return at(80, { type: "final", response: response("SOFT_FRICTION") });
    case "calm":
      return at(80, { type: "final", response: CALM });
    default:
      return at(80, { type: "final", response: response("HARD_HOLD") });
  }
}

function makePort(name: string) {
  const messageListeners: Listener[] = [];
  const port = {
    name,
    onMessage: { addListener: (f: Listener) => void messageListeners.push(f), removeListener: () => {} },
    onDisconnect: { addListener: () => {}, removeListener: () => {} },
    disconnect: () => {},
    postMessage: () => {
      const post = (m: ScanMessage): void => messageListeners.forEach((f) => f(m));
      if (name === "guardian-scan") scanScript(post);
      else checkScript(post);
    },
  };
  return port;
}

const chromeMock = {
  storage: {
    local: {
      get: async (keys?: string | string[]) => {
        const list = keys === undefined ? Object.keys(storage) : Array.isArray(keys) ? keys : [keys];
        return Object.fromEntries(list.filter((k) => k in storage).map((k) => [k, storage[k]]));
      },
      set: async (items: Record<string, unknown>) => void Object.assign(storage, items),
    },
    onChanged: { addListener: () => {}, removeListener: () => {} },
  },
  runtime: {
    connect: ({ name }: { name: string }) => makePort(name),
    onMessage: {
      addListener: (f: Listener) => void runtimeListeners.push(f),
      removeListener: (f: Listener) => void runtimeListeners.splice(runtimeListeners.indexOf(f), 1),
    },
  },
};
(globalThis as unknown as { chrome: unknown }).chrome = chromeMock;

mountGuardian(css);

const trigger = (message: TriggerMessage): void => runtimeListeners.forEach((f) => f(message));
if (scenario.startsWith("scan-")) setTimeout(() => trigger({ type: "guardian-trigger", mode: "screenshot" }), 400);
else if (!["idle", "autoprotect"].includes(scenario)) setTimeout(() => trigger({ type: "guardian-trigger", mode: "text" }), 400);

document.documentElement.dataset.harnessReady = scenario;
