/**
 * MoMo Guardian design tokens, shared by web/ and extension/ Tailwind configs (Req 40.1).
 * See docs/BRAND.md for when to use each token.
 *
 * Brand: MoMo pink #A50064 is the only accent. Tier colours keep their meaning and are never
 * used as decoration: safe = emerald, caution = amber, danger = red. Danger is a true red
 * (#C4162A), far enough from MoMo pink that a HARD card never reads as "brand".
 */
export const colors = {
  momo: {
    50: "#FDF2F8",
    100: "#FCE8F3",
    200: "#F8C9E2",
    300: "#EE9BC8",
    400: "#D4489A",
    500: "#B8107A",
    600: "#A50064",
    700: "#8A0054",
    800: "#6E0043",
    900: "#4D002F",
    DEFAULT: "#A50064",
    hover: "#8A0054",
    tint: "#FCE8F3",
    ring: "#D4489A",
    deep: "#6E0043",
  },
  /** Text and surfaces. Ink is a plum-leaning dark so text sits well next to MoMo pink. */
  ink: {
    DEFAULT: "#22161F",
    muted: "#5B4A57",
  },
  canvas: "#F7F2F5",
  line: "#EADFE6",
  safe: { DEFAULT: "#047857", bg: "#ECFDF5", line: "#A7F3D0", text: "#065F46" },
  caution: { DEFAULT: "#B45309", bg: "#FFF8EB", line: "#FCD34D", text: "#7C2D12" },
  danger: { DEFAULT: "#C4162A", bg: "#FEF2F2", line: "#FCA5A5", text: "#B91C1C" },
} as const;

export const fontFamily = {
  sans: ["Be Vietnam Pro", "ui-sans-serif", "system-ui", "-apple-system", "Segoe UI", "Roboto", "sans-serif"],
};

/** Smallest text is 13px (Req 40.1). */
export const fontSize: Record<string, [string, { lineHeight: string }]> = {
  xs: ["0.8125rem", { lineHeight: "1.125rem" }],
};

export const borderRadius = {
  card: "16px",
  btn: "12px",
  sheet: "24px",
};

export const boxShadow = {
  card: "0 1px 2px rgba(34, 22, 31, 0.05), 0 2px 8px rgba(34, 22, 31, 0.06)",
  lift: "0 8px 24px rgba(165, 0, 100, 0.18)",
};
