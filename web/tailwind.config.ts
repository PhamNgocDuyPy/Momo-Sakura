import type { Config } from "tailwindcss";

/**
 * Design tokens shared with the browser extension (Req 40.1).
 * Tier colours keep their meaning: ALLOW emerald, SOFT_FRICTION amber, HARD_HOLD red.
 * Spacing uses Tailwind's default 4px grid. Nothing below 13px: `text-xs` is raised to 13px.
 */
const config: Config = {
  content: ["./index.html", "./src/**/*.{ts,tsx}"],
  theme: {
    extend: {
      colors: {
        momo: {
          DEFAULT: "#A50064",
          hover: "#8A0054",
          tint: "#FCE8F3",
          ring: "#D4489A",
        },
      },
      borderRadius: {
        card: "16px",
        btn: "12px",
      },
      fontFamily: {
        sans: ["Inter", "ui-sans-serif", "system-ui", "-apple-system", "Segoe UI", "Roboto", "sans-serif"],
      },
      fontSize: {
        xs: ["0.8125rem", { lineHeight: "1.125rem" }],
      },
      minHeight: { tap: "44px" },
      minWidth: { tap: "44px" },
      boxShadow: {
        card: "0 1px 2px rgba(15, 23, 42, 0.06), 0 1px 3px rgba(15, 23, 42, 0.08)",
      },
    },
  },
  plugins: [],
};
export default config;
