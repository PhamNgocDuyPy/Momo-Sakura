import { useState } from "react";
import type { CheckResponse } from "../../types/api";
import BankHandoff from "../transfer/BankHandoff";
import Button from "../ui/Button";
import { useCalm } from "./CalmShield";
import CooldownGate from "./CooldownGate";
import ReachOut from "./ReachOut";
import TransferNowButton, { canShowTransferNow, type TransferNavState } from "./TransferNowButton";

export const PAUSE_LABEL_VI = "Tạm dừng & xác minh";
export const SOFT_TRANSFER_LABEL_VI = "Vẫn chuyển sau khi xác minh";

/** Primary action for SOFT_FRICTION and HARD_HOLD. Hidden inside CalmShield, which has its own. */
export function PauseVerifyButton() {
  const calm = useCalm();
  const [paused, setPaused] = useState(false);
  if (calm) return null;
  return (
    <>
      <Button block data-testid="pause-verify" onClick={() => setPaused(true)}>
        {PAUSE_LABEL_VI}
      </Button>
      {paused && (
        <p data-testid="pause-verify-note" role="status" className="rounded-btn bg-amber-50 p-3 text-sm text-amber-900">
          Bạn chưa cần làm gì thêm. Hãy gọi người thân hoặc tổng đài để xác minh trước khi chuyển tiền.
        </p>
      )}
    </>
  );
}

interface Props {
  response: CheckResponse;
  confirmationToken?: string | null;
  /** Absent when the host cannot open the transfer page. */
  onTransfer?: (state: TransferNavState) => void;
}

/** Action hierarchy by tier for the popup result card (Req 20.5, 27.3, 40.1). */
export default function TierActions({ response, confirmationToken, onTransfer }: Props) {
  const calm = useCalm();
  const tier = response.verdict.decision_tier;
  const prefill = response.prefill;
  const handoff =
    prefill?.bank_bin && prefill.account_number ? (
      <BankHandoff
        verdictId={response.verdict_id}
        tier={tier}
        handoffAllowed={response.ui_hints.handoff_allowed}
        bankBin={prefill.bank_bin}
        accountNumber={prefill.account_number}
        amountVnd={prefill.amount_vnd}
        memo={prefill.memo}
      />
    ) : null;

  if (tier === "ALLOW") {
    return (
      <>
        {onTransfer && (
          <TransferNowButton response={response} confirmationToken={confirmationToken ?? null} onTransfer={onTransfer} />
        )}
        {handoff}
      </>
    );
  }

  if (tier === "HARD_HOLD") {
    // Calm Shield owns the primary action; only the "no QR while held" note stays in the card.
    if (calm) return handoff;
    return (
      <>
        <PauseVerifyButton />
        <ReachOut hints={response.ui_hints} />
        {handoff}
      </>
    );
  }

  // Inside Calm Shield the only way on is the dimmed "Tôi đã hiểu, tiếp tục" (Req 27.4); the gate shows after that.
  if (calm) return null;

  // SOFT_FRICTION: verification first; the outline transfer button opens after cooldown + answers.
  const proceed = (): void => {
    if (!onTransfer) return;
    onTransfer({
      prefill: prefill ?? {
        bank_bin: null,
        account_number: null,
        amount_vnd: null,
        memo: null,
        source_integrity_for_flow_a: "USER_TYPED",
      },
      origin_verdict_id: response.verdict_id,
      ...(confirmationToken ? { confirmation_token: confirmationToken } : {}),
    });
  };
  return (
    <>
      <PauseVerifyButton />
      {onTransfer && canShowTransferNow(response) && (
        <CooldownGate
          key={response.verdict_id}
          coolingOffSeconds={response.verdict.cooling_off_seconds}
          questions={response.verdict.system2_check_questions}
          continueLabel={SOFT_TRANSFER_LABEL_VI}
          continueVariant="secondary"
          onContinue={proceed}
        />
      )}
    </>
  );
}
