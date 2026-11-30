// Options page with a mocked `chrome` API (harness for scripts/screenshots.mjs).
import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import Options from "../../src/options/Options";
import { AUTO_PROTECT_KEY } from "../../src/shared/autoProtect";
import "../../src/options/options.css";

const granted = new URLSearchParams(location.search).get("granted") === "1";
const storage: Record<string, unknown> = {
  guardianSessionId: "3f2b8c1e-9a4d-4c55-8e0b-5d7a1c9e2f40",
  [AUTO_PROTECT_KEY]: { "chat.zalo.me": true, "web.telegram.org": true },
};
(globalThis as unknown as { chrome: unknown }).chrome = {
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
  permissions: {
    contains: async () => granted,
    request: async () => true,
    remove: async () => true,
  },
};

createRoot(document.getElementById("root") as HTMLElement).render(
  <StrictMode>
    <Options />
  </StrictMode>,
);
document.documentElement.dataset.harnessReady = "options";
