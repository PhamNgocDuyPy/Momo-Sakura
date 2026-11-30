import type { Config } from "tailwindcss";
import { borderRadius, boxShadow, colors, fontFamily, fontSize } from "../design/tokens";

/**
 * Design tokens live in design/tokens.ts and are shared with the browser extension (Req 40.1).
 * Brand rules: docs/BRAND.md. Spacing uses Tailwind's default 4px grid.
 */
const config: Config = {
  content: ["./index.html", "./src/**/*.{ts,tsx}"],
  theme: {
    extend: {
      colors,
      borderRadius,
      fontFamily,
      fontSize,
      minHeight: { tap: "44px" },
      minWidth: { tap: "44px" },
      boxShadow,
    },
  },
  plugins: [],
};
export default config;
