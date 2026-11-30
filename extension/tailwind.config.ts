import type { Config } from "tailwindcss";
// Design tokens shared with the web app (Requirement 40.1).
const config: Config = {
  content: ["./options.html", "./src/**/*.{ts,tsx}", "./tests/harness/**/*.{ts,tsx,html}"],
  theme: {
    extend: {
      colors: {
        momo: { DEFAULT: "#A50064", hover: "#8A0054", tint: "#FCE8F3", ring: "#D4489A" },
      },
      fontFamily: {
        sans: ["Inter", "ui-sans-serif", "system-ui", "-apple-system", "Segoe UI", "Roboto", "sans-serif"],
      },
      borderRadius: { card: "16px", btn: "12px" },
      // Smallest text is 13px.
      fontSize: { xs: ["0.8125rem", { lineHeight: "1.25rem" }] },
      minHeight: { touch: "44px" },
      minWidth: { touch: "44px" },
    },
  },
  plugins: [],
};
export default config;