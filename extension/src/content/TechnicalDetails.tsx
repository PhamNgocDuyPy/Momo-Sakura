import { useId, useState } from "react";

/** Collapsed "Chi tiết kỹ thuật": reason codes and other identifiers are for support, not for end users. */
export default function TechnicalDetails({ codes }: { codes: string[] }) {
  const [open, setOpen] = useState(false);
  const id = useId();
  if (codes.length === 0) return null;
  return (
    <div data-testid="technical-details" className="mt-2 text-xs text-slate-500">
      <button
        type="button"
        data-testid="tech-toggle"
        aria-expanded={open}
        aria-controls={id}
        onClick={() => setOpen((v) => !v)}
        className="-ml-2 inline-flex min-h-touch items-center rounded-btn px-2 text-xs font-medium text-slate-500 underline-offset-2 hover:text-slate-700 hover:underline"
      >
        Chi tiết kỹ thuật
      </button>
      {open && (
        <p id={id} data-testid="reason-codes" className="break-words text-xs text-slate-500">
          {codes.join(" · ")}
        </p>
      )}
    </div>
  );
}