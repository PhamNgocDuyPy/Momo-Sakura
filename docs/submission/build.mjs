// Renders the submission PDFs from the HTML sources: `node docs/submission/build.mjs`.
// Needs `npm install` in web/ (Playwright core + Be Vietnam Pro) and a Playwright Chromium
// (`npx playwright-core install chromium` once).
import { createRequire } from "node:module";
import { dirname, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
const require = createRequire(resolve(here, "../../web/package.json"));
const { chromium } = require("playwright-core");

const jobs = [
  { html: "guide.html", pdf: "MoMo-Guardian-Huong-dan-su-dung.pdf", opts: { format: "A4" } },
  { html: "slides.html", pdf: "MoMo-Guardian-Slide.pdf", opts: { width: "1280px", height: "720px" } },
];

// `node build.mjs slides` builds only the jobs whose HTML name contains an argument.
const only = process.argv.slice(2);
const browser = await chromium.launch({ channel: "chromium" });
try {
  for (const job of jobs.filter((j) => !only.length || only.some((o) => j.html.includes(o)))) {
    const page = await browser.newPage();
    await page.goto(pathToFileURL(resolve(here, job.html)).href, { waitUntil: "networkidle" });
    await page.evaluate(() => document.fonts.ready);
    await page.pdf({ path: resolve(here, job.pdf), printBackground: true, preferCSSPageSize: true, ...job.opts });
    console.log("wrote", job.pdf);
    await page.close();
  }
} finally {
  await browser.close();
}
