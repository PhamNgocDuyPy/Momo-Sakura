// Reduced mirror of backend/guardian/schemas/api_models.py (CheckResponse, FlowBStage2Event,
// UiHints) and schemas/verdict.py (GuardianVerdict). Only fields the extension reads.

export type DecisionTier = "ALLOW" | "SOFT_FRICTION" | "HARD_HOLD";
export const DECISION_TIERS: readonly DecisionTier[] = ["ALLOW", "SOFT_FRICTION", "HARD_HOLD"];

export type ExtensionOrigin = "EXTENSION_SELECTION" | "EXTENSION_PAGE_TEXT";
/** Origins the service worker sets itself for the screenshot scan (never accepted from a content script). */
export type ScanOrigin = "OCR" | "QR_IMAGE";
export type CheckOrigin = ExtensionOrigin | ScanOrigin;

export interface GuardianVerdict {
  decision_tier: DecisionTier;
  reason_codes: string[];
  evidence_bullets: string[];
  system2_check_questions: string[];
  cooling_off_seconds: number;
}

export interface UiHints {
  calm_shield: boolean;
  hotline: string | null;
}

/** Present when the backend needs the user to confirm the recipient name (R2, OCR account numbers). */
export interface NameConfirmation {
  pending_id: string;
  display_name?: string | null;
  bank_name?: string | null;
}
export interface CheckResponse {
  request_id: string;
  verdict_id: string;
  channel: string;
  verdict: GuardianVerdict;
  ui_hints: UiHints;
  name_confirmation?: NameConfirmation | null;
}

export interface Stage2Event {
  event: "stage2";
  request_id: string;
  provisional_tier: DecisionTier;
  provisional_reason_codes: string[];
  red_alert: boolean;
}

export interface FinalEvent {
  event: "final";
  response: CheckResponse;
}

/** Error body of the backend: `{error, message_vi}`. */
export interface ErrorEvent {
  event: "error";
  error: string;
  message_vi: string;
}

export type StreamEvent = Stage2Event | FinalEvent | ErrorEvent;

/** Request body of POST /api/flow-b/check (FlowBCheckRequest). */
export interface FlowBCheckRequest {
  content: { origin: CheckOrigin; text?: string; qr_payload?: string };
  mode: "GENERAL";
  explicit_consent_flag: false;
}

// ---- messages between content script and service worker (port "guardian-check") ----

export const CHECK_PORT_NAME = "guardian-check";

export interface CheckRequestMessage {
  type: "check";
  text: string;
  origin: ExtensionOrigin;
}

export type BackgroundMessage =
  | { type: "stage2"; event: Stage2Event }
  | { type: "final"; response: CheckResponse }
  | { type: "error"; message_vi: string };

/** One-shot message from the service worker (menu / shortcut) to the content script. */
export interface TriggerMessage {
  type: "guardian-trigger";
  /** "screenshot" starts the screenshot scan instead of the text check. */
  mode?: "text" | "screenshot";
  /** Text from the context menu's `selectionText`, when available. */
  selectionText?: string;
}
// ---- screenshot scan (Requirement 39) ----
export const SCAN_PORT_NAME = "guardian-scan";
/** Content script -> service worker on the `guardian-scan` port. No image data ever travels this way. */
export interface ScanRequestMessage {
  type: "scan";
}
export type ScanStep = "capture" | "read" | "check";
export type ScanReadKind = "qr" | "text";
/** Service worker -> content script on the `guardian-scan` port (plus the shared check messages). */
export type ScanMessage =
  | BackgroundMessage
  | { type: "scan-progress"; step: ScanStep; percent?: number }
  /** Sent once the page has been captured, so the content script can show its overlay again. */
  | { type: "scan-captured" }
  /** What was read from the image; shown in the "Xem nội dung đã đọc" list. */
  | { type: "scan-read"; kind: ScanReadKind; text: string };