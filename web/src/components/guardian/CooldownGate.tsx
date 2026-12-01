import { useEffect, useState } from "react";
import Button from "../ui/Button";
import System2Questions from "./System2Questions";

interface Props {
  coolingOffSeconds: number;
  questions: string[];
  /** Called when the user presses continue after cooldown and all questions are answered. */
  onContinue: (answeredCount: number) => void;
  busy?: boolean;
  /** Label of the continue button. */
  continueLabel?: string;
  /** "secondary" renders the continue action as an outline button (SOFT_FRICTION hierarchy). */
  continueVariant?: "primary" | "secondary";
}

export default function CooldownGate({ coolingOffSeconds, questions, onContinue,
  busy = false,
  continueLabel = "Tiếp tục chuyển tiền",
  continueVariant = "primary",
}: Props) {
  const [remaining, setRemaining] = useState(coolingOffSeconds);
  const [answered, setAnswered] = useState<boolean[]>(() => questions.map(() => false));

  useEffect(() => {
    setRemaining(coolingOffSeconds);
    if (coolingOffSeconds <= 0) return;
    const timer = setInterval(() => {
      setRemaining((r) => {
        if (r <= 1) {
          clearInterval(timer);
          return 0;
        }
        return r - 1;
      });
    }, 1000);
    return () => clearInterval(timer);
  }, [coolingOffSeconds]);

  const answeredCount = answered.filter(Boolean).length;
  const allAnswered = answeredCount >= questions.length;
  const ready = remaining === 0 && allAnswered && !busy;

  return (
    <div className="space-y-3">
      <System2Questions
        questions={questions}
        answered={answered}
        onAnswer={(i) => setAnswered((prev) => prev.map((v, idx) => (idx === i ? true : v)))}
      />
      {remaining > 0 && (
        <p role="timer" className="rounded-btn bg-amber-50 p-3 text-sm font-medium text-amber-900">
          Vui lòng chờ {remaining} giây để suy nghĩ lại.
        </p>
      )}
      <Button
        block
        variant={continueVariant}
        data-testid="cooldown-continue"
        disabled={!ready}
        onClick={() => onContinue(answeredCount)}
      >
        {continueLabel}
      </Button>
    </div>
  );
}
