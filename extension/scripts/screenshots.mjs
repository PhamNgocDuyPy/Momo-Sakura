// Visual check of the extension UI: builds the harness (real content App + Options page with a mocked
// chrome API), serves it on a local non-default port and captures 1280x800 PNGs into screenshots/.
// Uses the installed Chrome via playwright-core; no browser is downloaded.
//   node scripts/screenshots.mjs [--only=name,name]
import { build } from "vite";
import react from "@vitejs/plugin-react";
import { chromium } from "playwright-core";
import { createServer } from "node:http";
import { existsSync, mkdirSync, readFileSync, statSync } from "node:fs";
import { dirname, extname, join, normalize, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { contentPostcss } from "./postcss-content.mjs";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const harness = join(root, "tests/harness");
const site = join(root, "screenshots/_harness");
const out = join(root, "screenshots");
const PORT = 4180;
const CHROME = process.env.CHROME_PATH ?? "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe";
const only = process.argv.find((a) => a.startsWith("--only="))?.slice(7).split(",");

if (!existsSync(CHROME)) throw new Error(`Chrome not found at ${CHROME}`);
mkdirSync(out, { recursive: true });

await build({
  root: harness,
  configFile: false,
  logLevel: "warn",
  base: "./",
  plugins: [react()],
  css: { postcss: contentPostcss(root) },
  define: { "process.env.NODE_ENV": JSON.stringify("production") },
  build: {
    outDir: site,
    emptyOutDir: true,
    target: "es2022",
    rollupOptions: { input: { index: join(harness, "index.html"), options: join(harness, "options.html") } },
  },
});

const MIME = { ".html": "text/html; charset=utf-8", ".js": "text/javascript", ".css": "text/css", ".png": "image/png" };
const server = createServer((req, res) => {
  const path = normalize(decodeURIComponent(new URL(req.url ?? "/", "http://x").pathname)).replace(/^([/\\])+/, "");
  const file = join(site, path === "" ? "index.html" : path);
  if (!file.startsWith(site) || !existsSync(file) || !statSync(file).isFile()) {
    res.writeHead(404).end("not found");
    return;
  }
  res.writeHead(200, { "Content-Type": MIME[extname(file)] ?? "application/octet-stream" });
  res.end(readFileSync(file));
});
await new Promise((ok) => server.listen(PORT, "127.0.0.1", ok));
const base = `http://127.0.0.1:${PORT}`;

/** name, url, selector to wait for, optional steps, reduced motion */
const SHOTS = [
  { name: "01-bubble-idle", url: "/index.html?scenario=idle", wait: "[data-testid=guardian-bubble]", reduce: true },
  { name: "02-autoprotect-chip", url: "/index.html?scenario=autoprotect", wait: "momo-guardian-chip", reduce: true },
  { name: "03-scan-text", url: "/index.html?scenario=text-scanning", wait: "[data-testid=scan-animation]" },
  { name: "04-scan-text-reduced-motion", url: "/index.html?scenario=text-scanning", wait: "[data-testid=scan-animation]", reduce: true },
  { name: "05-stage2-red-alert", url: "/index.html?scenario=stage2-hard", wait: "[data-testid=stage2-red-alert]", reduce: true },
  { name: "06-result-allow", url: "/index.html?scenario=allow", wait: "[data-testid=result-panel]", reduce: true },
  { name: "07-result-soft", url: "/index.html?scenario=soft", wait: "[data-testid=result-panel]", reduce: true },
  { name: "08-result-hard", url: "/index.html?scenario=hard", wait: "[data-testid=result-panel]", reduce: true },
  { name: "09-calm-shield", url: "/index.html?scenario=calm", wait: "[data-testid=calm-shield]", reduce: true },
  { name: "10-error", url: "/index.html?scenario=error", wait: "[data-testid=error-panel]", reduce: true },
  { name: "11-scan-ocr-progress", url: "/index.html?scenario=scan-ocr", wait: "[data-testid=ocr-progress]" },
  { name: "12-scan-result-ocr", url: "/index.html?scenario=scan-soft", wait: "[data-testid=result-panel]", reduce: true, click: "[data-testid=read-toggle]" },
  { name: "13-scan-result-qr-hard", url: "/index.html?scenario=scan-qr-hard", wait: "[data-testid=result-panel]", reduce: true },
  { name: "14-scan-error-permission", url: "/index.html?scenario=scan-permission", wait: "[data-testid=error-panel]", reduce: true },
  { name: "15-scan-error-nothing", url: "/index.html?scenario=scan-nothing", wait: "[data-testid=error-panel]", reduce: true },
  { name: "16-focus-ring", url: "/index.html?scenario=soft", wait: "[data-testid=result-panel]", reduce: true, keys: ["Tab"] },
  { name: "17-options", url: "/options.html", wait: "[data-testid=scan-permission-section]", reduce: true, full: true },
  { name: "18-options-granted", url: "/options.html?granted=1", wait: "[data-testid=scan-permission-revoke]", reduce: true, full: true },
];

const browser = await chromium.launch({ executablePath: CHROME, headless: true });
let failed = 0;
try {
  for (const shot of SHOTS) {
    if (only && !only.some((o) => shot.name.includes(o))) continue;
    const context = await browser.newContext({
      viewport: { width: 1280, height: 800 },
      reducedMotion: shot.reduce ? "reduce" : "no-preference",
    });
    const page = await context.newPage();
    const errors = [];
    page.on("pageerror", (e) => errors.push(String(e)));
    try {
      await page.goto(base + shot.url);
      await page.waitForSelector(shot.wait, { timeout: 8000 });
      if (shot.click) await page.click(shot.click);
      for (const key of shot.keys ?? []) await page.keyboard.press(key);
      await page.waitForTimeout(shot.reduce ? 500 : 900);
      await page.screenshot({ path: join(out, `${shot.name}.png`), fullPage: Boolean(shot.full) });
      console.log(`ok   ${shot.name}${errors.length ? "  (page errors: " + errors.join("; ") + ")" : ""}`);
    } catch (e) {
      failed += 1;
      console.error(`FAIL ${shot.name}: ${e instanceof Error ? e.message : e}`);
    } finally {
      await context.close();
    }
  }
} finally {
  await browser.close();
  await new Promise((done) => server.close(done));
}
if (failed) process.exitCode = 1;
console.log(`Screenshots in ${out}`);
