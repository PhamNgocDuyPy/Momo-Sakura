import { act, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { MemoryRouter } from "react-router-dom";

vi.mock("qrcode", () => ({ default: { toDataURL: vi.fn() } }));
vi.mock("../src/services/api", async (orig) => {
  const actual = await orig<typeof import("../src/services/api")>();
  return { ...actual, api: { encodeQr: vi.fn() } };
});

import TierActions, { PAUSE_LABEL_VI, SOFT_TRANSFER_LABEL_VI } from "../src/components/guardian/TierActions";
import ResultCard from "../src/components/guardian/ResultCard";
import BillsAndSubscriptions, { latestBillPerProvider } from "../src/components/dashboard/BillsAndSubscriptions";
import { makeCheckResponse } from "./fixtures";
import type { CheckResponse, WalletSummary } from "../src/types/api";

const QUESTIONS = ["Bạn đã gọi lại người thân chưa?"];

function renderActions(response: CheckResponse, onTransfer = vi.fn()) {
  render(
    <MemoryRouter>
      <TierActions response={response} onTransfer={onTransfer} />
    </MemoryRouter>,
  );
  return onTransfer;
}

describe("TierActions hierarchy", () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());

  it("SOFT: primary is Tạm dừng & xác minh; transfer is secondary, disabled until cooldown and answers", () => {
    const res = makeCheckResponse(
      "SOFT_FRICTION",
      { show_transfer_now: true },
      { verdict: { ...makeCheckResponse("SOFT_FRICTION").verdict, cooling_off_seconds: 3, system2_check_questions: QUESTIONS } },
    );
    const onTransfer = renderActions(res);
    const pause = screen.getByTestId("pause-verify");
    expect(pause).toHaveTextContent(PAUSE_LABEL_VI);
    expect(pause.className).toContain("bg-momo");
    expect(screen.queryByTestId("transfer-now")).toBeNull();
    expect(screen.queryByTestId("bank-handoff-button")).toBeNull();

    const go = screen.getByTestId("cooldown-continue");
    expect(go).toHaveTextContent(SOFT_TRANSFER_LABEL_VI);
    expect(go.className).not.toContain("bg-momo ");
    expect(go).toBeDisabled();
    expect(screen.getByRole("timer")).toBeInTheDocument();

    fireEvent.click(screen.getByLabelText("Rồi - câu 1"));
    expect(go).toBeDisabled(); // answered but cooldown still running
    act(() => {
      vi.advanceTimersByTime(3500);
    });
    expect(go).toBeEnabled();
    fireEvent.click(go);
    expect(onTransfer).toHaveBeenCalledTimes(1);
  });

  it("HARD: no transfer, no bank handoff button; only a short blocked line", () => {
    renderActions(makeCheckResponse("HARD_HOLD", { show_transfer_now: true, handoff_allowed: false }));
    expect(screen.getByTestId("pause-verify")).toBeInTheDocument();
    expect(screen.queryByTestId("transfer-now")).toBeNull();
    expect(screen.queryByTestId("cooldown-continue")).toBeNull();
    expect(screen.queryByTestId("bank-handoff-button")).toBeNull();
    expect(screen.getByTestId("bank-handoff-blocked")).toBeInTheDocument();
  });

  it("ALLOW: Chuyển ngay is primary and bank handoff is offered", () => {
    renderActions(makeCheckResponse("ALLOW", { show_transfer_now: true }));
    const btn = screen.getByTestId("transfer-now");
    expect(btn).toHaveTextContent("Chuyển ngay");
    expect(btn.className).toContain("bg-momo");
    expect(screen.queryByTestId("pause-verify")).toBeNull();
    expect(screen.getByTestId("bank-handoff-button")).toBeInTheDocument();
  });
});

describe("ResultCard listing panel", () => {
  const listing = {
    product_category: "OTHER",
    product_key: null,
    listed_price_vnd: 50_000_000,
    reference_price_vnd: null,
    discount_percent: null,
    requires_deposit: false,
  } as unknown as NonNullable<CheckResponse["extensions"]>["listing"];

  it("is absent without extensions.listing", () => {
    render(<ResultCard response={makeCheckResponse("HARD_HOLD")} />);
    expect(screen.queryByTestId("listing-panel")).toBeNull();
  });

  it("is not rendered on HARD from a non-shop playbook", () => {
    const res = makeCheckResponse("HARD_HOLD", {}, {
      extensions: { receipt: null, listing, promo: null } as CheckResponse["extensions"],
      signals: { scam_playbook: "AUTHORITY_IMPERSONATION", manipulation_cues: [], url_flags: [], prefilter_score: null },
    });
    render(<ResultCard response={res} />);
    expect(screen.queryByTestId("listing-panel")).toBeNull();
  });

  it("is rendered for a normal listing", () => {
    const res = makeCheckResponse("SOFT_FRICTION", {}, {
      extensions: { receipt: null, listing, promo: null } as CheckResponse["extensions"],
    });
    render(<ResultCard response={res} />);
    expect(screen.getByTestId("listing-panel")).toBeInTheDocument();
  });
});

describe("Dashboard bills", () => {
  type Bill = WalletSummary["bills"][number];
  const mk = (provider_id: string, period: string, due: string): Bill => ({
    provider_id,
    provider_name: provider_id.toUpperCase(),
    period,
    amount_vnd: 100000,
    due_date: due,
    status: "UNPAID",
  });
  const bills = [
    mk("evn", "2026-03", "2026-04-10"),
    mk("evn", "2026-05", "2026-06-10"),
    mk("evn", "2026-04", "2026-05-10"),
    mk("nuoc", "2026-04", "2026-05-12"),
  ];

  it("keeps the latest period per provider", () => {
    const latest = latestBillPerProvider(bills);
    expect(latest).toHaveLength(2);
    expect(latest.find((b) => b.provider_id === "evn")?.period).toBe("2026-05");
  });

  it("renders one row per provider", () => {
    render(<BillsAndSubscriptions bills={bills} subscriptions={[]} />);
    expect(screen.getAllByText(/Đến hạn/)).toHaveLength(2);
    expect(screen.getAllByText("EVN")).toHaveLength(1);
  });
});
