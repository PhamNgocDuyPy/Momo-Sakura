import { motion } from "framer-motion";
import type { CheckResponse } from "../shared/types";
import TierActions from "./TierActions";
import { CALM_BANNER_VI, CALM_MAX_BULLETS, NAME_CONFIRM_NOTE_VI, TIER_STYLE, telHref } from "./tier";

interface Props {
  response: CheckResponse;
  webUrl: string;
  onClose: () => void;
}

// Compact, high-contrast mode adapted from web/src/components/guardian/CalmShield.tsx.
export default function CalmShield({ response, webUrl, onClose }: Props) {
  const { verdict, ui_hints: hints } = response;
  const style = TIER_STYLE[verdict.decision_tier];
  const bullets = verdict.evidence_bullets.slice(0, CALM_MAX_BULLETS);
  return (
    <motion.section
      aria-label="Kết quả kiểm tra"
      data-testid="calm-shield"
      data-tier={verdict.decision_tier}
      className="space-y-3 rounded-card border-2 border-slate-900 bg-white p-4 text-[1.125rem] leading-relaxed text-slate-900"
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
    >
      <p
        role="alert"
        data-testid="calm-banner"
        className="rounded-btn bg-slate-900 px-4 py-3 text-[1.25rem] font-bold leading-snug text-white"
      >
        {CALM_BANNER_VI}
      </p>
      <h2 data-testid="tier-label" className={`text-[1.25rem] font-bold leading-snug ${style.title}`}>
        {style.label}
      </h2>
      {bullets.length > 0 && (
        <ul data-testid="evidence" className="list-disc space-y-2 pl-6 font-medium">
          {bullets.map((b) => (
            <li key={b}>{b}</li>
          ))}
        </ul>
      )}
      {response.name_confirmation && (
        <p data-testid="name-confirmation-note" className="rounded-btn bg-momo-tint p-3 text-base">
          {NAME_CONFIRM_NOTE_VI}
        </p>
      )}
      {hints.hotline && (
        <a
          href={telHref(hints.hotline)}
          data-testid="calm-hotline"
          className="flex min-h-touch items-center justify-center rounded-btn border-2 border-slate-900 px-4 py-3 text-center font-bold text-slate-900"
        >
          Gọi tổng đài {hints.hotline}
        </a>
      )}
      <TierActions tier={verdict.decision_tier} webUrl={webUrl} onClose={onClose} />
    </motion.section>
  );
}