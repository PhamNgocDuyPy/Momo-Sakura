import { fireEvent, render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { afterEach, describe, expect, it, vi } from "vitest";
import ScanPopup from "../src/components/guardian/ScanPopup";
import GuardianBubble from "../src/components/guardian/GuardianBubble";
import FastUnblockDialog from "../src/components/transfer/FastUnblockDialog";
import Button from "../src/components/ui/Button";
import Card from "../src/components/ui/Card";
import IconButton from "../src/components/ui/IconButton";
import Skeleton from "../src/components/ui/Skeleton";
import { ErrorState, EmptyState } from "../src/components/ui/StateMessage";
import TierBadge from "../src/components/ui/TierBadge";
import { TIER_STYLE } from "../src/components/ui/tier";
import DashboardPage from "../src/pages/DashboardPage";
import { GuardianProvider, initialGuardianState } from "../src/state/guardianStore";

afterEach(() => vi.unstubAllGlobals());

describe("shared primitives", () => {
  it("Button variants keep a 44px tap target and the focus ring", () => {
    for (const variant of ["primary", "secondary", "ghost", "danger"] as const) {
      const { unmount } = render(<Button variant={variant}>Nút</Button>);
      const cls = screen.getByRole("button", { name: "Nút" }).className;
      expect(cls).toContain("min-h-tap");
      expect(cls).toContain("min-w-tap");
      expect(cls).toContain("focus-visible:ring-2");
      expect(cls).toContain("rounded-btn");
      unmount();
    }
    render(<Button>Mặc định</Button>);
    expect(screen.getByRole("button", { name: "Mặc định" })).toHaveAttribute("type", "button");
  });

  it("IconButton exposes its aria-label and a 44px target", () => {
    render(<IconButton aria-label="Đóng">x</IconButton>);
    const b = screen.getByRole("button", { name: "Đóng" });
    expect(b.className).toContain("min-h-tap");
  });

  it("Card uses the card radius and names its section", () => {
    render(
      <Card title="Tiêu đề" headingId="t1">
        nội dung
      </Card>,
    );
    expect(screen.getByRole("region", { name: "Tiêu đề" }).className).toContain("rounded-card");
  });

  it("TierBadge keeps the tier colour meaning and never claims 100% safe", () => {
    expect(TIER_STYLE.ALLOW.box).toContain("safe-");
    expect(TIER_STYLE.SOFT_FRICTION.box).toContain("caution-");
    expect(TIER_STYLE.HARD_HOLD.box).toContain("danger-");
    for (const t of Object.values(TIER_STYLE)) expect(t.label).not.toMatch(/100%|an toàn tuyệt đối/i);
    render(<TierBadge tier="HARD_HOLD" />);
    expect(screen.getByTestId("tier-badge")).toHaveAttribute("data-tier", "HARD_HOLD");
  });

  it("ErrorState shows an alert with a retry action; EmptyState and Skeleton render", () => {
    const retry = vi.fn();
    render(
      <>
        <ErrorState onRetry={retry} />
        <EmptyState>Trống</EmptyState>
        <Skeleton />
      </>,
    );
    expect(screen.getByRole("alert")).toHaveTextContent("Không kết nối được");
    fireEvent.click(screen.getByRole("button", { name: "Thử lại" }));
    expect(retry).toHaveBeenCalledTimes(1);
    expect(screen.getByTestId("empty-state")).toHaveTextContent("Trống");
    expect(screen.getByTestId("skeleton")).toHaveAttribute("aria-hidden", "true");
  });
});

describe("accessibility behaviours", () => {
  function renderPopup() {
    render(
      <GuardianProvider initialState={{ ...initialGuardianState, popup: { ...initialGuardianState.popup, open: true } }}>
        <GuardianBubble />
        <ScanPopup />
      </GuardianProvider>,
    );
  }

  it("popup is a modal dialog, takes focus, and Esc closes it", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => new Response(null, { status: 404 })));
    renderPopup();
    const dialog = screen.getByRole("dialog", { name: "Guardian" });
    expect(dialog).toHaveAttribute("aria-modal", "true");
    expect(dialog).toHaveFocus();
    expect(screen.getByRole("button", { name: "Đóng" })).toBeInTheDocument();
    fireEvent.keyDown(document, { key: "Escape" });
    expect(await screen.findByLabelText("Mở Guardian")).toBeInTheDocument();
  });

  it("bubble has an aria-label and the popup has a status live region", () => {
    render(
      <GuardianProvider>
        <GuardianBubble />
      </GuardianProvider>,
    );
    expect(screen.getByRole("button", { name: "Mở Guardian" })).toBeInTheDocument();
    renderPopup();
    expect(screen.getByTestId("scan-live")).toHaveAttribute("aria-live", "polite");
  });

  it("FastUnblockDialog is a modal dialog and Esc cancels", () => {
    const onCancel = vi.fn();
    render(<FastUnblockDialog verdictId="v" onUnblocked={() => undefined} onCancel={onCancel} />);
    expect(screen.getByRole("dialog", { name: "Mở chặn nhanh" })).toHaveAttribute("aria-modal", "true");
    fireEvent.keyDown(document, { key: "Escape" });
    expect(onCancel).toHaveBeenCalledTimes(1);
  });
});

describe("dashboard states", () => {
  it("shows a Vietnamese loading state, then an error banner with retry when the backend is down", async () => {
    const fetchMock = vi.fn(async () => {
      throw new TypeError("Failed to fetch");
    });
    vi.stubGlobal("fetch", fetchMock);
    render(
      <MemoryRouter>
        <DashboardPage />
      </MemoryRouter>,
    );
    expect(screen.getByTestId("dashboard-loading")).toBeInTheDocument();
    const alert = await screen.findByTestId("error-state");
    expect(alert).toHaveTextContent("Không kết nối được tới máy chủ Guardian");
    fireEvent.click(screen.getByRole("button", { name: "Thử lại" }));
    expect(await screen.findByTestId("error-state")).toBeInTheDocument();
    expect(fetchMock.mock.calls.length).toBeGreaterThanOrEqual(2);
  });
});
