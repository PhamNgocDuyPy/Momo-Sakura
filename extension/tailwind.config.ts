import type { Config } from "tailwindcss";
import { borderRadius, boxShadow, colors, fontFamily } from "../design/tokens";

// Design tokens shared with the web app (Requirement 40.1). Brand rules: docs/BRAND.md.
// The content script lives in a shadow root on third-party pages, so the web font is not loaded
// there; the system fallback in fontFamily is used instead.
const config: Config = {
  content: ["./options.html", "./src/**/*.{ts,tsx}", "./tests/harness/**/*.{ts,tsx,html}"],
  theme: {
    extend: {
      colors,
      fontFamily,
      borderRadius,
      boxShadow,
      // Smallest text is 13px.
      fontSize: { xs: ["0.8125rem", { lineHeight: "1.25rem" }] },
      minHeight: { touch: "44px" },
      minWidth: { touch: "44px" },
    },
  },
  plugins: [],
};
export default config;
