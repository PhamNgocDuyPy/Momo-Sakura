// Task 32: demo-mode shortcut and "reach out" actions on a held transfer.
import { render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it } from "vitest";
import ReachOut, { NOTIFY_CONTACT_VI, smsHref } from "../src/components/guardian/ReachOut";
import TierActions from "../src/components/guardian/TierActions";
import { readDemoMode } from "../src/lib/demoMode";
import { makeCheckResponse } from "./fixtures";

beforeEach(() => localStorage.clear());

describe("demo mode", () => {
  it("is off by default, turned on by ?demo=1 and remembered, turned off by ?demo=0", () => {
    expect(readDemoMode("")).toBe(false);
    expect(readDemoMode("?demo=1")).toBe(true);
    expect(readDemoMode("")).toBe(true);
    expect(readDemoMode("?demo=0")).toBe(false);
    expect(readDemoMode("")).toBe(false);
  });
});

describe("ReachOut", () => {
  const hints = { hotline: "1900545441", trusted_contacts: [{ name: "Mẹ", phone: "0901 234 567" }] };

  it("offers call links for the hotline and the contact, and a pre-written text", () => {
    render(<ReachOut hints={hints} />);
    const hrefs = screen.getAllByRole("link").map((a) => a.getAttribute("href"));
    expect(hrefs).toContain("tel:1900545441");
    expect(hrefs).toContain("tel:0901234567");
    expect(screen.getByTestId("notify-contact")).toHaveAttribute("href", smsHref("0901234567"));
    expect(screen.getByTestId("notify-contact")).toHaveTextContent("Nhắn cho Mẹ gọi lại cho bạn");
  });

  it("never puts the suspicious content, account or amount in the text", () => {
    const body = decodeURIComponent(smsHref("0901234567").split("body=")[1] ?? "");
    expect(body).toBe(NOTIFY_CONTACT_VI);
    expect(body).not.toMatch(/\d{6,}/);
  });

  it("renders nothing without a hotline or contacts", () => {
    const { container } = render(<ReachOut hints={{ hotline: null, trusted_contacts: [] }} />);
    expect(container).toBeEmptyDOMElement();
  });
});

describe("HARD_HOLD without Calm Shield", () => {
  it("shows the pause action and the reach-out links, never a transfer button", () => {
    const response = makeCheckResponse("HARD_HOLD", {
      calm_shield: false,
      hotline: "1900545441",
      trusted_contacts: [{ name: "Mẹ", phone: "0901234567" }],
    });
    render(<TierActions response={response} onTransfer={() => undefined} />);
    expect(screen.getByTestId("pause-verify")).toBeInTheDocument();
    expect(screen.getByTestId("reach-out")).toBeInTheDocument();
    expect(screen.queryByText(/Chuyển ngay|Vẫn chuyển/)).toBeNull();
  });
});
