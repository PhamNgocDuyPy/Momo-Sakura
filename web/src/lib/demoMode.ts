/**
 * Demo mode shows the "Kịch bản demo" shortcut on the dashboard (task 32.3).
 * Off by default so the app looks like the real product. `?demo=1` turns it on and remembers it on
 * this device, `?demo=0` turns it off. Opening /demo directly always works and also turns it on.
 */
const KEY = "guardian.demo";

function storage(): Storage | null {
  try {
    return typeof localStorage === "undefined" ? null : localStorage;
  } catch {
    return null;
  }
}

export function setDemoMode(on: boolean): void {
  const s = storage();
  if (!s) return;
  if (on) s.setItem(KEY, "1");
  else s.removeItem(KEY);
}

/** Applies `?demo=1` / `?demo=0` from `search`, then returns the current mode. */
export function readDemoMode(search: string = typeof window === "undefined" ? "" : window.location.search): boolean {
  const flag = new URLSearchParams(search).get("demo");
  if (flag === "1") setDemoMode(true);
  if (flag === "0") setDemoMode(false);
  return storage()?.getItem(KEY) === "1";
}
