// PostCSS setup for CSS that is inlined into a page's Shadow DOM. Host pages often change the root
// font size (for example `html { font-size: 62.5% }`), which would shrink every rem value, so rem
// is converted to px (1rem = 16px) to keep text at the sizes the design tokens promise.
import autoprefixer from "autoprefixer";
import tailwindcss from "tailwindcss";
import { resolve } from "node:path";

const remToPx = () => ({
  postcssPlugin: "guardian-rem-to-px",
  Declaration(decl) {
    if (!decl.value.includes("rem")) return;
    decl.value = decl.value.replace(/(-?\d*\.?\d+)rem\b/g, (_, n) => `${+(parseFloat(n) * 16).toFixed(3)}px`);
  },
});
remToPx.postcss = true;

export function contentPostcss(root) {
  return { plugins: [tailwindcss({ config: resolve(root, "tailwind.config.ts") }), autoprefixer(), remToPx()] };
}