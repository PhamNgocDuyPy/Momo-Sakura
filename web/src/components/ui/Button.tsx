import type { ButtonHTMLAttributes, ReactNode } from "react";

export type ButtonVariant = "primary" | "secondary" | "ghost" | "danger";
export type ButtonSize = "sm" | "md" | "lg";

const SIZE: Record<ButtonSize, string> = {
  sm: "min-h-tap min-w-tap px-3 py-2 text-sm",
  md: "min-h-tap min-w-tap px-4 py-2 text-base",
  lg: "min-h-[56px] min-w-tap px-5 py-3 text-lg",
};

const BASE =
  "inline-flex items-center justify-center gap-2 rounded-btn font-semibold " +
  "transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-momo-ring focus-visible:ring-offset-2 " +
  "disabled:cursor-not-allowed";

const VARIANT: Record<ButtonVariant, string> = {
  primary: "bg-momo text-white hover:bg-momo-hover active:bg-momo-hover disabled:bg-slate-200 disabled:text-slate-500",
  secondary:
    "border border-momo bg-white text-momo hover:bg-momo-tint disabled:border-slate-200 disabled:bg-white disabled:text-slate-500",
  ghost: "bg-transparent text-slate-700 hover:bg-slate-100 disabled:text-slate-500",
  danger:
    "border border-red-600 bg-white text-red-800 hover:bg-red-50 disabled:border-slate-200 disabled:text-slate-500",
};

/** Class string for non-button elements (links) that must look like a Button. */
export function buttonClass(variant: ButtonVariant = "primary", extra = "", size: ButtonSize = "md"): string {
  return `${BASE} ${SIZE[size]} ${VARIANT[variant]} ${extra}`.trim();
}

interface Props extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: ButtonVariant;
  size?: ButtonSize;
  /** Stretch to the container width. */
  block?: boolean;
  children: ReactNode;
}

/** Shared button: 12px radius, at least 44x44 px, visible focus ring. Defaults to type="button". */
export default function Button({
  variant = "primary",
  size = "md",
  block = false,
  className = "",
  type = "button",
  ...rest
}: Props) {
  return (
    <button type={type} className={buttonClass(variant, `${block ? "w-full " : ""}${className}`, size)} {...rest} />
  );
}
