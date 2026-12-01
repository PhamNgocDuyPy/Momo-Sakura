import type { DecisionTier } from "../shared/types";
import ActionBar from "./ActionBar";
import OpenGuardianButton from "./OpenGuardianButton";

interface Props {
  tier: DecisionTier;
  webUrl: string;
  onClose: () => void;
}

/**
 * ALLOW: "Mở MoMo Guardian" is primary. SOFT_FRICTION / HARD_HOLD: pausing to verify is primary and
 * the web app link is secondary, so nothing that leads toward a transfer is ever the main action.
 */
export default function TierActions({ tier, webUrl, onClose }: Props) {
  if (tier === "ALLOW") {
    return (
      <ActionBar>
        <OpenGuardianButton webUrl={webUrl} />
        <button type="button" onClick={onClose} data-testid="result-close" className="g-btn-secondary">
          Đóng
        </button>
      </ActionBar>
    );
  }
  return (
    <ActionBar>
      <button type="button" onClick={onClose} data-testid="result-close" className="g-btn-primary">
        Tôi sẽ xác minh trước
      </button>
      <OpenGuardianButton webUrl={webUrl} variant="secondary" />
    </ActionBar>
  );
}