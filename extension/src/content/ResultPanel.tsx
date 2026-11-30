import { motion } from "framer-motion";
import type { CheckResponse } from "../shared/types";
import CalmShield from "./CalmShield";
import TechnicalDetails from "./TechnicalDetails";
import TierActions from "./TierActions";
import TierIcon from "./TierIcon";
import { NAME_CONFIRM_NOTE_VI, TIER_STYLE, coolingText } from "./tier";

interface Props {
  response: CheckResponse;
  /** Web app URL from settings; the "Mở MoMo Guardian" button opens it in a new tab. */
  webUrl: string;
  onClose: () => void;
}

/**
 * Final result. Renders only strings from GuardianVerdict / ui_hints (backend templates) plus fixed
 * extension labels. Never claims a message is 100% safe. Reason codes stay behind "Chi tiết kỹ thuật".
 */
export default function ResultPanel({ response, webUrl, onClose }: Props) {
  const { verdict, ui_hints: hints } = response;
  if (hints.calm_shield) return <CalmShield response={response} webUrl={webUrl} onClose={onClose} />;
  const style = TIER_STYLE[verdict.decision_tier];
  const cooling = coolingText(verdict.cooling_off_seconds);
  return (
    <motion.section
      aria-label="Kết quả kiểm tra"
      data-testid="result-panel"
      data-tier={verdict.decision_tier}
      className={`rounded-card border-2 p-4 ${style.box}`}
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
    >
      <div className="flex items-center gap-3">
        <TierIcon tier={verdict.decision_tier} />
        <h2 data-testid="tier-label" className={`text-lg font-bold leading-snug ${style.title}`}>
          {style.label}
        </h2>
      </div>
      {verdict.evidence_bullets.length > 0 && (
        <ul data-testid="evidence" className="mt-3 list-disc space-y-1 pl-5 text-base text-slate-800">
          {verdict.evidence_bullets.map((b) => (
            <li key={b}>{b}</li>
          ))}
        </ul>
      )}
      {verdict.system2_check_questions.length > 0 && (
        <div data-testid="system2" className="mt-4 rounded-btn bg-white p-3 text-base">
          <p className="font-semibold text-slate-900">Hãy tự hỏi trước khi chuyển tiền</p>
          <ul className="mt-1 list-disc space-y-1 pl-5 text-slate-800">
            {verdict.system2_check_questions.map((q) => (
              <li key={q}>{q}</li>
            ))}
          </ul>
        </div>
      )}
      {response.name_confirmation && (
        <p
          data-testid="name-confirmation-note"
          className="mt-4 rounded-btn border border-momo-ring bg-momo-tint p-3 text-base text-slate-900"
        >
          {NAME_CONFIRM_NOTE_VI}
        </p>
      )}
      {cooling && (
        <p data-testid="cooling" className="mt-4 text-base font-medium text-slate-800">
          {cooling}
        </p>
      )}
      <p className="mt-4 text-xs text-slate-600">
        Kết quả chỉ để tham khảo. Hãy xác minh qua kênh chính thức trước khi chuyển tiền.
      </p>
      <TechnicalDetails codes={verdict.reason_codes} />
      <TierActions tier={verdict.decision_tier} webUrl={webUrl} onClose={onClose} />
    </motion.section>
  );
}