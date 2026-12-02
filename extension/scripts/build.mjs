// Builds the extension into dist/:
//  1. background.js  - ES module service worker (single file, public/ copied here)
//  2. content.js     - classic-script IIFE, CSS inlined into the Shadow DOM at runtime
//  3. options.html   - options page (+ assets/)
//  4. offscreen.html - offscreen document that runs tesseract.js + jsQR locally
//  5. tesseract/     - worker, WASM core and Vietnamese traineddata copied from node_modules
import { build } from "vite";
import react from "@vitejs/plugin-react";
import { fileURLToPath } from "node:url";
import { dirname, resolve } from "node:path";
import { readFileSync, writeFileSync } from "node:fs";
import { contentPostcss } from "./postcss-content.mjs";
import { copyTesseractAssets } from "./tesseract-assets.mjs";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
// Optional: GUARDIAN_PUBLIC_URL=https://54.210.32.190.sslip.io builds a package for a deployed server.
const publicUrl = (process.env.GUARDIAN_PUBLIC_URL ?? "").trim().replace(/\/+$/, "");
if (publicUrl && !/^https:\/\/[^/]+$/.test(publicUrl)) {
  throw new Error(`GUARDIAN_PUBLIC_URL must be an https origin, got "${publicUrl}"`);
}
const common = {
  root,
  configFile: false,
  logLevel: "warn",
  plugins: [react()],
  define: {
    "process.env.NODE_ENV": JSON.stringify("production"),
    __GUARDIAN_PUBLIC_URL__: JSON.stringify(publicUrl),
  },
};

await build({
  ...common,
  build: {
    outDir: "dist",
    emptyOutDir: true,
    target: "es2022",
    lib: { entry: resolve(root, "src/background.ts"), formats: ["es"], fileName: () => "background.js" },
  },
});

await build({
  ...common,
  publicDir: false,
  // Shadow DOM CSS: rem -> px so a host page with a custom root font size cannot shrink the UI.
  css: { postcss: contentPostcss(root) },
  build: {
    outDir: "dist",
    emptyOutDir: false,
    target: "es2022",
    lib: {
      entry: resolve(root, "src/content/mount.tsx"),
      formats: ["iife"],
      name: "MomoGuardianContent",
      fileName: () => "content.js",
    },
  },
});

await build({
  ...common,
  publicDir: false,
  base: "./",
  build: {
    outDir: "dist",
    emptyOutDir: false,
    target: "es2022",
    rollupOptions: { input: resolve(root, "options.html") },
  },
});

await build({
  ...common,
  publicDir: false,
  base: "./",
  build: {
    outDir: "dist",
    emptyOutDir: false,
    target: "es2022",
    chunkSizeWarningLimit: 2000,
    rollupOptions: { input: resolve(root, "offscreen.html") },
  },
});
copyTesseractAssets(resolve(root, "dist"));

if (publicUrl) {
  // Let the service worker call the server and show the bubble on its demo chat page.
  const path = resolve(root, "dist/manifest.json");
  const manifest = JSON.parse(readFileSync(path, "utf8"));
  manifest.host_permissions = [...new Set([...manifest.host_permissions, `${publicUrl}/*`])];
  manifest.content_scripts[0].matches = [...new Set([...manifest.content_scripts[0].matches, `${publicUrl}/*`])];
  writeFileSync(path, `${JSON.stringify(manifest, null, 2)}\n`);
  console.log(`Extension built into extension/dist for ${publicUrl}`);
} else {
  console.log("Extension built into extension/dist");
}