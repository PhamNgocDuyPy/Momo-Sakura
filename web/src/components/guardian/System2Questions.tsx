interface Props {
  questions: string[];
  /** answers[i] is true once question i has been answered. */
  answered: boolean[];
  onAnswer: (index: number) => void;
}

export default function System2Questions({ questions, answered, onAnswer }: Props) {
  if (questions.length === 0) return null;
  return (
    <ul className="space-y-2" aria-label="Câu hỏi kiểm tra">
      {questions.map((q, i) => (
        <li key={q} className="rounded-card border border-slate-200 bg-white p-3 text-sm">
          <p>{q}</p>
          <div className="mt-2 flex gap-2">
            {["Rồi", "Chưa"].map((label) => (
              <button
                key={label}
                type="button"
                aria-label={`${label} - câu ${i + 1}`}
                aria-pressed={answered[i] === true}
                onClick={() => onAnswer(i)}
                className={`min-h-tap min-w-tap rounded-btn border px-4 py-2 text-sm font-medium focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-momo-ring focus-visible:ring-offset-2 ${answered[i] === true ? "border-momo bg-momo-tint text-momo" : "border-slate-300 text-slate-700"}`}
              >
                {label}
              </button>
            ))}
          </div>
        </li>
      ))}
    </ul>
  );
}
