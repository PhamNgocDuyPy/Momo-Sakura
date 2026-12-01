const STORAGE_KEY = "guardian.session";
/** Fallback when storage is blocked, so one page load keeps one id. */
let memoryId: string | null = null;

/**
 * Returns this device's session id (uuid v4), creating it on first use.
 *
 * Stored in localStorage, not sessionStorage: a warning found in one tab (Flow B → Risk_Memory) must
 * still protect a transfer started in another tab, and the Shield_Card counters must survive closing
 * the tab and restarting the backend (STORE_DB_PATH). Clearing site data starts a new session.
 */
export function getSessionId(): string {
  let id: string | null = memoryId;
  try {
    id = localStorage.getItem(STORAGE_KEY);
  } catch {
    // Storage blocked (private mode): fall through to a fresh id for this page load.
  }
  if (!id) {
    id = crypto.randomUUID();
    memoryId = id;
    try {
      localStorage.setItem(STORAGE_KEY, id);
    } catch {
      // Session is then page-scoped; Guardian still works.
    }
  }
  return id;
}

export function resetSessionId(): void {
  memoryId = null;
  try {
    localStorage.removeItem(STORAGE_KEY);
  } catch {
    // nothing to clear
  }
}
