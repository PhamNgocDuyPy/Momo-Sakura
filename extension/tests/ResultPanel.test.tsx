import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import ErrorPanel from "../src/content/ErrorPanel";
import Overlay from "../src/content/Overlay";
import ResultPanel from "../src/content/ResultPanel";
import { CALM_BANNER_VI } from "../src/content/tier";
import { makeResponse } from "./helpers";

const WEB = "http://localhost:5173";

describe("ResultPanel", () => {
  it("shows only verdict text, HARD styling, cooling note and no visible reason codes", () => {
    const { container } = render(<ResultPanel response={makeResponse()} webUrl={WEB} onClose={() => {}} />);
    const panel = screen.getByTestId("result-panel");
    expect(panel).toHaveAttribute("data-tier", "HARD_HOLD");
    expect(panel.className).toContain("border-danger-line");
    expect(panel.className).toContain("bg-danger-bg");
    expect(screen.getByTestId("tier-label")).toHaveTextContent("Guardian đã tạm giữ giao dịch này");
    expect(screen.getByText("Người gửi tự xưng là công an và đòi chuyển tiền gấp.")).toBeInTheDocument();
    expect(screen.getByTestId("system2")).toHaveTextContent("Cơ quan chức năng có bao giờ");
    expect(screen.getByTestId("cooling")).toHaveTextContent("1 phút");
    expect(screen.queryByTestId("reason-codes")).toBeNull();
    expect(container.textContent).not.toContain("RC_");
    expect(container.textContent).not.toMatch(/100\s*%\s*an toàn/i);
    expect(screen.getByTestId("open-guardian")).toHaveAttribute("href", WEB);
    expect(screen.getByTestId("open-guardian")).toHaveAttribute("target", "_blank");
  });

  it("reveals reason codes only after opening \"Chi tiết kỹ thuật\"", () => {
    render(<ResultPanel response={makeResponse()} webUrl={WEB} onClose={() => {}} />);
    const toggle = screen.getByTestId("tech-toggle");
    expect(toggle).toHaveTextContent("Chi tiết kỹ thuật");
    expect(toggle).toHaveAttribute("aria-expanded", "false");
    expect(screen.queryByText(/RC_AUTHORITY_COERCION/)).toBeNull();
    fireEvent.click(toggle);
    expect(toggle).toHaveAttribute("aria-expanded", "true");
    expect(screen.getByTestId("reason-codes")).toHaveTextContent("RC_AUTHORITY_COERCION");
    fireEvent.click(toggle);
    expect(screen.queryByTestId("reason-codes")).toBeNull();
  });

  it("puts the actions in a sticky bar and the overlay panel scrolls within the viewport", () => {
    render(<Overlay state={{ phase: "final", response: makeResponse() }} webUrl={WEB} onClose={() => {}} />);
    const bar = screen.getByTestId("action-bar");
    expect(bar.className).toContain("sticky");
    expect(bar.className).toContain("bottom-0");
    expect(bar).toContainElement(screen.getByTestId("open-guardian"));
    expect(bar).toContainElement(screen.getByTestId("result-close"));
    const dialog = screen.getByTestId("guardian-dialog");
    expect(dialog.className).toContain("max-h-[calc(100vh-2rem)]");
    expect(dialog.className).toContain("overflow-y-auto");
  });

  it.each([["SOFT_FRICTION"], ["HARD_HOLD"]] as const)("%s: verifying first is primary, the web app link is secondary", (tier) => {
    const response = makeResponse();
    response.verdict = { ...response.verdict, decision_tier: tier };
    const onClose = vi.fn();
    render(<ResultPanel response={response} webUrl={WEB} onClose={onClose} />);
    const buttons = screen.getByTestId("action-bar").querySelectorAll("a, button");
    expect(buttons[0]).toHaveAttribute("data-testid", "result-close");
    expect(buttons[0]).toHaveTextContent("Tôi sẽ xác minh trước");
    expect(buttons[0].className).toContain("g-btn-primary");
    expect(screen.getByTestId("open-guardian").className).toContain("g-btn-secondary");
    expect(screen.getByTestId("open-guardian").className).not.toContain("g-btn-primary");
    fireEvent.click(buttons[0]);
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it("ALLOW keeps \"Mở MoMo Guardian\" as the primary action", () => {
    const response = makeResponse();
    response.verdict = { ...response.verdict, decision_tier: "ALLOW", reason_codes: ["RC_NO_SCAM_SIGNAL_FOUND"] };
    render(<ResultPanel response={response} webUrl={WEB} onClose={() => {}} />);
    const buttons = screen.getByTestId("action-bar").querySelectorAll("a, button");
    expect(buttons[0]).toHaveAttribute("data-testid", "open-guardian");
    expect(buttons[0].className).toContain("g-btn-primary");
    expect(screen.getByTestId("result-close").className).toContain("g-btn-secondary");
  });

  it("renders no free text beyond verdict fields and fixed labels", () => {
    const response = makeResponse();
    // Extra fields an LLM could fill must never reach the DOM.
    (response as unknown as Record<string, unknown>).reasoning_summary = "TEXT-FROM-LLM-SHOULD-NOT-APPEAR";
    (response.verdict as unknown as Record<string, unknown>).reasoning_summary = "TEXT-FROM-LLM-SHOULD-NOT-APPEAR";
    const { container } = render(<ResultPanel response={response} webUrl={WEB} onClose={() => {}} />);
    expect(container.textContent).not.toContain("TEXT-FROM-LLM");
  });

  it("styles ALLOW as green without claiming absolute safety", () => {
    const response = makeResponse();
    response.verdict = {
      decision_tier: "ALLOW",
      reason_codes: ["RC_NO_SCAM_SIGNAL_FOUND"],
      evidence_bullets: [],
      system2_check_questions: [],
      cooling_off_seconds: 0,
    };
    const { container } = render(<ResultPanel response={response} webUrl={WEB} onClose={() => {}} />);
    expect(screen.getByTestId("result-panel").className).toContain("bg-safe-bg");
    expect(screen.getByTestId("tier-label")).toHaveTextContent("Chưa thấy dấu hiệu bất thường");
    expect(container.textContent).not.toMatch(/100\s*%/);
    expect(container.textContent).not.toMatch(/tuyệt đối an toàn|hoàn toàn an toàn/i);
    expect(screen.queryByTestId("cooling")).toBeNull();
  });

  it("closes through the close button", () => {
    const onClose = vi.fn();
    render(<ResultPanel response={makeResponse()} webUrl={WEB} onClose={onClose} />);
    fireEvent.click(screen.getByTestId("result-close"));
    expect(onClose).toHaveBeenCalledTimes(1);
  });
});

describe("Calm Shield", () => {
  const calm = () =>
    makeResponse({
      ui_hints: { calm_shield: true, hotline: "1900 5454 41" },
      verdict: {
        decision_tier: "HARD_HOLD",
        reason_codes: ["RC_AUTHORITY_COERCION"],
        evidence_bullets: ["Một", "Hai", "Ba", "Bốn"],
        system2_check_questions: ["Câu hỏi?"],
        cooling_off_seconds: 60,
      },
    });

  it("shows the banner, at most 3 bullets and a tel: link to the hotline", () => {
    render(<ResultPanel response={calm()} webUrl={WEB} onClose={() => {}} />);
    expect(screen.getByTestId("calm-shield")).toBeInTheDocument();
    expect(screen.getByTestId("calm-banner")).toHaveTextContent(CALM_BANNER_VI);
    expect(CALM_BANNER_VI).toBe("MoMo không bao giờ gọi điện yêu cầu bạn chuyển tiền");
    expect(screen.getByTestId("evidence").querySelectorAll("li")).toHaveLength(3);
    expect(screen.queryByText("Bốn")).toBeNull();
    expect(screen.getByTestId("calm-hotline")).toHaveAttribute("href", "tel:1900545441");
    expect(screen.getByTestId("tier-label").parentElement?.className).toContain("text-[1.125rem]");
  });

  it("has a sticky action bar, no reason codes, and verify-first as primary", () => {
    render(<ResultPanel response={calm()} webUrl={WEB} onClose={() => {}} />);
    expect(screen.getByTestId("action-bar").className).toContain("sticky");
    expect(screen.queryByTestId("reason-codes")).toBeNull();
    expect(screen.getByTestId("result-close").className).toContain("g-btn-primary");
    expect(screen.getByTestId("open-guardian").className).toContain("g-btn-secondary");
  });
  it("omits the call link when there is no hotline", () => {
    const r = calm();
    r.ui_hints.hotline = null;
    render(<ResultPanel response={r} webUrl={WEB} onClose={() => {}} />);
    expect(screen.queryByTestId("calm-hotline")).toBeNull();
  });
});

describe("error path", () => {
  it("ErrorPanel shows the Vietnamese message and no verdict", () => {
    const { container } = render(<ErrorPanel message="Không kết nối được tới MoMo Guardian." onClose={() => {}} />);
    expect(screen.getByTestId("error-message")).toHaveTextContent("Không kết nối được");
    expect(container.textContent).not.toMatch(/ALLOW|Chưa thấy dấu hiệu bất thường/);
    expect(container.querySelector("[data-tier]")).toBeNull();
  });

  it("ErrorPanel keeps its actions in a sticky bar", () => {
    render(<ErrorPanel message="Lỗi" onRetry={() => {}} onClose={() => {}} />);
    const bar = screen.getByTestId("action-bar");
    expect(bar.className).toContain("sticky");
    expect(bar).toContainElement(screen.getByTestId("error-retry"));
    expect(bar).toContainElement(screen.getByTestId("error-close"));
  });
  it("Overlay in error state shows no result panel and no ALLOW wording", () => {
    const { container } = render(
      <Overlay state={{ phase: "error", message: "MoMo Guardian phản hồi quá lâu. Vui lòng thử lại sau." }} webUrl={WEB} onClose={() => {}} />,
    );
    expect(screen.getByTestId("error-panel")).toBeInTheDocument();
    expect(screen.queryByTestId("result-panel")).toBeNull();
    expect(container.textContent).not.toMatch(/ALLOW|Chưa thấy dấu hiệu bất thường/);
  });
});

describe("Overlay", () => {
  it("closes on Escape and on the close button", () => {
    const onClose = vi.fn();
    render(<Overlay state={{ phase: "scanning", charCount: 10 }} webUrl={WEB} onClose={onClose} />);
    expect(screen.getByTestId("scan-animation")).toBeInTheDocument();
    fireEvent.keyDown(window, { key: "Escape" });
    expect(onClose).toHaveBeenCalledTimes(1);
    fireEvent.click(screen.getByTestId("overlay-close"));
    expect(onClose).toHaveBeenCalledTimes(2);
  });

  it("shows the red alert on stage2 with red_alert", () => {
    render(
      <Overlay
        state={{
          phase: "stage2",
          charCount: 10,
          stage2: {
            event: "stage2",
            request_id: "r",
            provisional_tier: "HARD_HOLD",
            provisional_reason_codes: [],
            red_alert: true,
          },
        }}
        webUrl={WEB}
        onClose={() => {}}
      />,
    );
    expect(screen.getByTestId("stage2-red-alert")).toBeInTheDocument();
    expect(screen.getByTestId("scan-animation")).toBeInTheDocument();
  });

  it("renders nothing while idle", () => {
    const { container } = render(<Overlay state={{ phase: "idle" }} webUrl={WEB} onClose={() => {}} />);
    expect(container.textContent).toBe("");
  });
});