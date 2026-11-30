import { Children, type ReactNode } from "react";
import { formatVnd } from "../../lib/amount";
import type { CheckResponse, Extensions } from "../../types/api";
import { TIER_STYLE } from "../ui/tier";
import SandboxBadge from "./SandboxBadge";
import { CALM_MAX_BULLETS, useCalm } from "./CalmShield";

interface Props {
  response: CheckResponse;
  /** Show the verdict's System 2 questions (template text) between the bullets and the actions. */
  showQuestions?: boolean;
  /** Action buttons rendered below the bullets (e.g. transfer, ask Guardian). */
  children?: ReactNode;
}

function safeVnd(n: number | null | undefined): string | null {
  return typeof n === "number" && Number.isSafeInteger(n) && n >= 0 ? formatVnd(n) : null;
}

/** `2026-06-30` or an ISO timestamp to `30/06/2026`; anything else is shown unchanged. */
function viDate(s: string): string {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(s);
  return m ? `${m[3]}/${m[2]}/${m[1]}` : s;
}

type Listing = NonNullable<Extensions["listing"]>;
type Promo = NonNullable<Extensions["promo"]>;

function cheaperPercent(l: Listing): number | null {
  if (l.discount_percent != null) return Math.round(l.discount_percent);
  if (l.listed_price_vnd != null && l.reference_price_vnd != null && l.reference_price_vnd > 0) {
    return Math.round((1 - l.listed_price_vnd / l.reference_price_vnd) * 100);
  }
  return null;
}

const LISTING_PLAYBOOKS = new Set(["NONE_DETECTED", "C2C_DEPOSIT_OR_FAKE_RECEIPT"]);

/** Listing panel only when the listing check really ran: never on HARD from a non-shop playbook. */
function showListing(response: CheckResponse): boolean {
  if (!response.extensions?.listing) return false;
  if (response.verdict.decision_tier !== "HARD_HOLD") return true;
  const playbook = response.signals?.scam_playbook ?? null;
  if (playbook === null || LISTING_PLAYBOOKS.has(playbook)) return true;
  return response.verdict.reason_codes.some((c) => c.startsWith("RC_PRICE_") || c === "RC_NO_REFERENCE_PRICE");
}

function ListingPanel({ listing, showTips }: { listing: Listing; showTips: boolean }) {
  const listed = safeVnd(listing.listed_price_vnd);
  const reference = safeVnd(listing.reference_price_vnd);
  const pct = cheaperPercent(listing);
  return (
    <div data-testid="listing-panel" className="mt-3 rounded-btn border border-line bg-white/80 p-3 text-sm">
      <h3 className="font-semibold text-ink">Giá món hàng</h3>
      <dl className="mt-1 grid grid-cols-2 gap-x-3 gap-y-1">
        <dt className="text-ink-muted">Giá rao</dt>
        <dd data-testid="listing-listed" className="text-right font-medium">
          {listed ?? "Chưa rõ"}
        </dd>
        <dt className="text-ink-muted">Giá tham chiếu</dt>
        <dd data-testid="listing-reference" className="text-right font-medium">
          {reference ?? "Chưa có giá tham chiếu"}
        </dd>
        {pct !== null && pct > 0 && (
          <>
            <dt className="text-ink-muted">Rẻ hơn tham chiếu</dt>
            <dd data-testid="listing-cheaper" className="text-right font-semibold text-amber-900">
              {pct}%
            </dd>
          </>
        )}
      </dl>
      {showTips && (
        <div data-testid="safe-payment-tips" className="mt-2 rounded-btn bg-canvas p-2 text-ink">
          <p className="font-medium">Cách thanh toán an toàn hơn</p>
          <ul className="mt-1 list-disc space-y-0.5 pl-5">
            <li>Ưu tiên thanh toán khi nhận hàng (COD) và kiểm tra hàng trước khi trả tiền.</li>
            <li>Dùng kênh có bảo vệ người mua của sàn thay vì chuyển khoản trực tiếp.</li>
            <li>Tránh đặt cọc hoặc chuyển trước cho người bán chưa xác minh.</li>
          </ul>
        </div>
      )}
    </div>
  );
}

function PromoPanel({ promo }: { promo: Promo }) {
  const official = promo.official_promo;
  return (
    <div data-testid="promo-panel" className="mt-3 rounded-btn border border-line bg-white/80 p-3 text-sm">
      <h3 className="font-semibold text-ink">Khuyến mãi của {promo.brand}</h3>
      <p
        data-testid="promo-match"
        className={`mt-1 font-medium ${promo.matched ? "text-emerald-800" : "text-amber-900"}`}
      >
        {promo.matched
          ? "Nội dung khớp với khuyến mãi chính thức Guardian đang có."
          : "Chưa thấy khuyến mãi chính thức nào khớp với nội dung này."}
      </p>
      {official ? (
        <p data-testid="promo-official" className="mt-1 text-ink-muted">
          Khuyến mãi chính thức: {official.title_vi} (đến {viDate(official.valid_to)})
        </p>
      ) : (
        <p className="mt-1 text-ink-muted">Guardian chưa có thông tin khuyến mãi chính thức để đối chiếu.</p>
      )}
    </div>
  );
}

/** Renders only strings that come from GuardianVerdict (template-backed) and typed response fields. */
export default function ResultCard({ response, showQuestions = false, children }: Props) {
  const calm = useCalm();
  const { verdict, extensions } = response;
  const style = TIER_STYLE[verdict.decision_tier];
  const bullets = calm ? verdict.evidence_bullets.slice(0, CALM_MAX_BULLETS) : verdict.evidence_bullets;
  const listing = showListing(response) ? (extensions?.listing ?? null) : null;
  const promo = calm ? null : (extensions?.promo ?? null);
  // Inside Calm Shield the transfer gate is hidden, so the self-check questions are shown here instead.
  const questions = calm ? verdict.system2_check_questions.slice(0, 2) : showQuestions ? verdict.system2_check_questions : [];
  return (
    <section
      aria-label="Kết quả kiểm tra"
      data-tier={verdict.decision_tier}
      className={`rounded-card border p-4 ${style.box} ${calm ? "text-[1.125rem] leading-relaxed" : ""}`}
    >
      <div className="flex flex-col items-start gap-2">
        <h2 className={`font-bold ${calm ? "text-[1.25rem]" : "text-lg leading-snug"} ${style.title}`}>{style.label}</h2>
        {response.sandbox_sources.length > 0 && <SandboxBadge />}
      </div>
      {bullets.length > 0 && (
        <ul
          className={`mt-3 list-disc space-y-1.5 pl-5 ${calm ? "text-[1.125rem] font-medium text-ink" : "text-sm text-ink"}`}
        >
          {bullets.map((b) => (
            <li key={b}>{b}</li>
          ))}
        </ul>
      )}
      {questions.length > 0 && (
        <div
          data-testid="result-questions"
          className={`mt-3 rounded-btn bg-white/70 p-3 text-ink ${calm ? "text-base" : "text-sm"}`}
        >
          <p className="font-semibold">Tự hỏi trước khi chuyển</p>
          {questions.map((q) => (
            <p key={q} className="mt-1">
              {q}
            </p>
          ))}
        </div>
      )}
      {listing && <ListingPanel listing={listing} showTips={response.ui_hints.safe_payment_tips} />}
      {promo && <PromoPanel promo={promo} />}
      {Children.toArray(children).length > 0 && <div className="mt-4 flex flex-col gap-2">{children}</div>}
    </section>
  );
}
