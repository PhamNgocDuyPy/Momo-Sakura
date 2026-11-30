import type { HTMLAttributes, ReactNode } from "react";

interface Props extends Omit<HTMLAttributes<HTMLElement>, "title"> {
  /** Visible heading; also names the section for screen readers. */
  title?: ReactNode;
  /** Stable id for the heading (aria-labelledby). */
  headingId?: string;
  children: ReactNode;
}

/** Shared card surface: 16px radius, white, soft shadow, 16px padding. */
export default function Card({ title, headingId, className = "", children, ...rest }: Props) {
  const labelled = title && headingId ? { "aria-labelledby": headingId } : {};
  return (
    <section className={`rounded-card bg-white p-4 shadow-card ${className}`} {...labelled} {...rest}>
      {title && (
        <h2 id={headingId} className="mb-3 text-base font-semibold text-slate-900">
          {title}
        </h2>
      )}
      {children}
    </section>
  );
}
