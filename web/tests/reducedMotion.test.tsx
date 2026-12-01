import { render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

// Must be in place before framer-motion reads the preference for the first time.
const matchMedia = vi.hoisted(() => {
  const fn = (q: string) => ({
    matches: q.includes("prefers-reduced-motion"),
    media: q,
    onchange: null,
    addEventListener: () => undefined,
    removeEventListener: () => undefined,
    addListener: () => undefined,
    removeListener: () => undefined,
    dispatchEvent: () => false,
  });
  Object.defineProperty(window, "matchMedia", { writable: true, configurable: true, value: fn });
  return fn;
});

import ScanAnimation from "../src/components/guardian/ScanAnimation";

describe("prefers-reduced-motion", () => {
  it("ScanAnimation drops pulse rings and blips and still announces progress", () => {
    expect(matchMedia("(prefers-reduced-motion: reduce)").matches).toBe(true);
    const { container } = render(<ScanAnimation status="stage1" />);
    const root = screen.getByTestId("scan-animation");
    expect(root).toHaveAttribute("data-reduced-motion", "true");
    expect(root).toHaveAttribute("aria-live", "polite");
    expect(container.querySelectorAll("span.rounded-full")).toHaveLength(0);
    expect(container.querySelectorAll("div.border-2")).toHaveLength(0);
    expect(screen.getByTestId("scan-sweep")).toBeInTheDocument();
  });
});
