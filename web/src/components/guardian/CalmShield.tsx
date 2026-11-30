import { createContext, useContext, useEffect, useState, type ReactNode } from "react";
import type { UiHints } from "../../types/api";
import { findVietnameseVoice, speak, stopSpeaking } from "../../services/tts";
import { PhoneIcon } from "../ui/icons";
import { ShieldIcon } from "./GuardianBubble";

export const CALM_BANNER_VI = "MoMo không bao giờ gọi điện yêu cầu bạn chuyển tiền";
export const CALM_MAX_BULLETS = 3;

const CalmContext = createContext(false);

/** True inside an active CalmShield: ResultCard uses it to cap bullets, enlarge text, hide promos. */
export function useCalm(): boolean {
  return useContext(CalmContext);
}

/** Formats "1900545441" as "1900 5454 41" and "0901234567" as "0901 234 567"; other formats unchanged. */
export function formatPhone(phone: string): string {
  const d = phone.replace(/\D/g, "");
  if (/^1900\d{6}$/.test(d)) return `${d.slice(0, 4)} ${d.slice(4, 8)} ${d.slice(8)}`;
  if (/^0\d{9}$/.test(d)) return `${d.slice(0, 4)} ${d.slice(4, 7)} ${d.slice(7)}`;
  return phone;
}

function telHref(phone: string): string {
  return `tel:${phone.replace(/[^\d+]/g, "")}`;
}

interface Props {
  hints: UiHints;
  /** Evidence bullets, read aloud with the banner. At most 3 are used. */
  bullets?: string[];
  /** Called when the user taps the primary "Tạm dừng & xác minh" button. */
  onPause?: () => void;
  /** When provided, a dimmed "continue" button is shown; the parent decides what continuing means. */
  onContinue?: () => void;
  /** After the user chose to continue, the shield steps aside and shows the normal layout. */
  dismissed?: boolean;
  children: ReactNode;
}

/** Wraps a ResultCard in a calm, high-contrast layout when `ui_hints.calm_shield` is on. */
export default function CalmShield({ hints, bullets = [], onPause, onContinue, dismissed = false, children }: Props) {
  const active = hints.calm_shield && !dismissed;
  const [voice, setVoice] = useState<SpeechSynthesisVoice | null>(null);
  const [paused, setPaused] = useState(false);

  useEffect(() => {
    if (!active) return;
    let cancelled = false;
    void findVietnameseVoice().then((v) => {
      if (!cancelled) setVoice(v);
    });
    return () => {
      cancelled = true;
      stopSpeaking();
    };
  }, [active]);

  if (!active) return <>{children}</>;

  const shown = bullets.slice(0, CALM_MAX_BULLETS);
  const callTargets: { key: string; label: string; phone: string }[] = [];
  if (hints.hotline) {
    callTargets.push({ key: "hotline", label: "Tổng đài", phone: hints.hotline });
  }
  hints.trusted_contacts.forEach((c, i) => {
    callTargets.push({ key: `tc${i}`, label: `Gọi ${c.name}`, phone: c.phone });
  });

  const readAloud = (): void => {
    void speak([CALM_BANNER_VI, ...shown].join(". "), voice);
  };

  return (
    <CalmContext.Provider value={true}>
      <div data-testid="calm-shield" className="space-y-3 text-[1.125rem] leading-relaxed text-ink">
        <p
          role="alert"
          data-testid="calm-banner"
          className="flex items-start gap-3 rounded-card bg-momo-deep px-4 py-3 text-[1.125rem] font-bold leading-snug text-white"
        >
          <ShieldIcon className="mt-0.5 h-6 w-6 shrink-0" />
          {CALM_BANNER_VI}
        </p>

        {children}

        {/* Sticky so the primary action stays on screen while the reasons above are read (Req 27.4). */}
        <div className="sticky bottom-0 z-10 -mx-4 bg-white/95 px-4 pb-2 pt-2 backdrop-blur">
        <button
          type="button"
          data-testid="calm-pause"
          onClick={() => {
            setPaused(true);
            onPause?.();
          }}
          className="min-h-[56px] w-full rounded-btn bg-momo px-4 py-3 text-[1.25rem] font-bold text-white shadow-lift hover:bg-momo-hover focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-momo-ring focus-visible:ring-offset-2"
        >
          Tạm dừng &amp; xác minh
        </button>
        </div>
        {paused && (
          <p data-testid="calm-paused" role="status" className="rounded-btn bg-caution-bg p-3 font-semibold text-caution-text">
            Bạn chưa cần làm gì thêm. Hãy gọi một trong các số dưới đây để xác minh trước khi chuyển tiền.
          </p>
        )}

        {callTargets.length > 0 && (
          <div
            data-testid="calm-call-list"
            className={`grid gap-2 ${callTargets.length > 1 ? "grid-cols-2" : "grid-cols-1"}`}
          >
            {callTargets.map((t) => (
              <a
                key={t.key}
                href={telHref(t.phone)}
                className="flex min-h-[56px] items-center gap-2 rounded-btn border border-momo bg-white px-3 py-2 text-momo hover:bg-momo-tint focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-momo-ring focus-visible:ring-offset-2"
              >
                <PhoneIcon className="h-5 w-5 shrink-0" />
                <span className="min-w-0 leading-tight">
                  <span className="block text-base font-bold">{t.label}</span>
                  <span className="block text-sm text-ink-muted">{formatPhone(t.phone)}</span>
                </span>
              </a>
            ))}
          </div>
        )}

        {voice && (
          <button
            type="button"
            data-testid="calm-read-aloud"
            onClick={readAloud}
            className="min-h-tap w-full rounded-btn border border-line bg-white px-4 py-3 text-base font-semibold text-ink"
          >
            Đọc to cho tôi nghe
          </button>
        )}

        {onContinue && (
          <button
            type="button"
            data-testid="calm-continue"
            onClick={onContinue}
            className="min-h-tap w-full px-4 py-2 text-base text-ink-muted underline"
          >
            Tôi đã hiểu, tiếp tục
          </button>
        )}
      </div>
    </CalmContext.Provider>
  );
}