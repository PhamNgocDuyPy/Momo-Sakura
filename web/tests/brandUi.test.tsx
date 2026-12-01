// Task 31: compact popup, calm-shield action order, dashboard "show more" lists, empty Shield card.
import { fireEvent, render, screen, within } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { beforeEach, describe, expect, it, vi } from "vitest";
import CalmShield, { formatPhone } from "../src/components/guardian/CalmShield";
import ResultCard from "../src/components/guardian/ResultCard";
import TierActions from "../src/components/guardian/TierActions";
import ScanPopup from "../src/components/guardian/ScanPopup";
import RecentTransactions, { RECENT_LIMIT } from "../src/components/dashboard/RecentTransactions";
import SpendingChart, { SPENDING_LIMIT } from "../src/components/dashboard/SpendingChart";
import ShieldCard from "../src/components/dashboard/ShieldCard";
import { GuardianProvider, initialGuardianState } from "../src/state/guardianStore";
import { CLIPBOARD_DENIED_MESSAGE_VI } from "../src/services/clipboard";
import type { WalletSummary } from "../src/types/api";
import { makeCheckResponse } from "./fixtures";

vi.mock("../src/services/ndjson", () => ({ streamFlowBCheck: vi.fn() }));
vi.mock("../src/services/ocr", () => ({ recognizeText: vi.fn() }));

beforeEach(() => {
  localStorage.clear();
  Object.defineProperty(navigator, "clipboard", { configurable: true, value: undefined });
});

function renderPopup() {
  return render(
    <GuardianProvider initialState={{ ...initialGuardianState, popup: { ...initialGuardianState.popup, open: true } }}>
      <ScanPopup />
    </GuardianProvider>,
  );
}

describe("ScanPopup idle layout", () => {
  it("has one primary action; manual entry and privacy start collapsed", () => {
    renderPopup();
    const dialog = screen.getByTestId("scan-popup");
    expect(within(dialog).getByTestId("paste-and-check")).toHaveTextContent("Dán & kiểm tra");
    expect(screen.getByTestId("manual-entry")).not.toHaveAttribute("open");
    expect(screen.getByTestId("privacy-settings")).not.toHaveAttribute("open");
    expect(screen.getByTestId("privacy-settings")).toHaveTextContent("Lưu bằng chứng: tắt. Tự đọc clipboard: tắt.");
  });

  it("opens manual entry and focuses the box when the clipboard cannot be read", async () => {
    renderPopup();
    fireEvent.click(screen.getByTestId("paste-and-check"));
    expect(await screen.findByTestId("popup-notice")).toHaveTextContent(CLIPBOARD_DENIED_MESSAGE_VI);
    expect(screen.getByTestId("manual-entry")).toHaveAttribute("open");
    expect(screen.getByLabelText(/Dán nội dung/)).toHaveFocus();
  });
});

describe("Calm Shield action order", () => {
  const response = makeCheckResponse("SOFT_FRICTION", {
    calm_shield: true,
    hotline: "1900545441",
    trusted_contacts: [{ name: "Mẹ", phone: "0901234567" }],
  });

  it("puts the reasons before the pause button and hides the transfer gate", () => {
    render(
      <CalmShield hints={response.ui_hints} onContinue={() => undefined}>
        <ResultCard response={response}>
          <TierActions response={response} onTransfer={() => undefined} />
        </ResultCard>
      </CalmShield>,
    );
    const card = screen.getByLabelText("Kết quả kiểm tra");
    const pause = screen.getByTestId("calm-pause");
    expect(card.compareDocumentPosition(pause) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(screen.queryByTestId("pause-verify")).toBeNull();
    expect(screen.queryByText("Vẫn chuyển sau khi xác minh")).toBeNull();
    expect(screen.getByTestId("calm-continue")).toBeInTheDocument();
  });

  it("shows the self-check questions inside the card", () => {
    render(
      <CalmShield hints={response.ui_hints}>
        <ResultCard response={response} />
      </CalmShield>,
    );
    if (response.verdict.system2_check_questions.length > 0) {
      expect(screen.getByTestId("result-questions")).toBeInTheDocument();
    }
  });

  it("formats hotline and mobile numbers with spaces", () => {
    expect(formatPhone("1900545441")).toBe("1900 5454 41");
    expect(formatPhone("0901234567")).toBe("0901 234 567");
    expect(formatPhone("+84 90")).toBe("+84 90");
  });
});

describe("Dashboard lists", () => {
  const tx: WalletSummary["recent_transactions"] = Array.from({ length: 8 }, (_, i) => ({
    id: `t${i}`,
    at: "2026-11-30T10:00:00+07:00",
    direction: "OUT",
    category: "FOOD",
    counterparty: `Quán ${i}`,
    amount_vnd: 10_000 * (i + 1),
  }));

  it("shows 5 recent transactions, then all after 'Xem thêm'", () => {
    render(<RecentTransactions transactions={tx} />);
    expect(screen.getAllByRole("listitem")).toHaveLength(RECENT_LIMIT);
    fireEvent.click(screen.getByTestId("show-more"));
    expect(screen.getAllByRole("listitem")).toHaveLength(8);
    expect(screen.getByTestId("show-more")).toHaveTextContent("Thu gọn");
  });

  it("lists the top 5 categories by amount, largest first", () => {
    const data = Array.from({ length: 7 }, (_, i) => ({ category: `c${i}`, label_vi: `Mục ${i}`, total_vnd: (i + 1) * 1000 }));
    render(<SpendingChart data={data} />);
    const items = screen.getAllByRole("listitem");
    expect(items).toHaveLength(SPENDING_LIMIT);
    expect(items[0]).toHaveTextContent("Mục 6");
    expect(screen.getByTestId("show-more")).toHaveTextContent("Xem tất cả 7 danh mục");
  });

  it("Shield card invites a first check instead of showing three zeros", () => {
    const onCheck = vi.fn();
    render(
      <MemoryRouter>
        <ShieldCard stats={{ checks: 0, ALLOW: 0, SOFT_FRICTION: 0, HARD_HOLD: 0 }} onCheck={onCheck} />
      </MemoryRouter>,
    );
    expect(screen.getByTestId("shield-empty")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Kiểm tra một tin nhắn" }));
    expect(onCheck).toHaveBeenCalledTimes(1);
  });
});
