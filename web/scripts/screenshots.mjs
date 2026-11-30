// Visual verification for the Guardian web UI (spec task 29.1).
//
// Starts the real backend (uvicorn, port 8010) and the production build of the web app (vite preview,
// port 4174, /api proxied to 8010), drives it with playwright-core and installed Chrome, and writes PNGs
// to web/screenshots/. Both servers are always stopped on exit (including Ctrl+C and errors).
//
// Usage (from web/):  node scripts/screenshots.mjs [--skip-build]
// Env overrides: CHROME_PATH, BACKEND_PYTHON, BACKEND_DIR, BACKEND_PORT, WEB_PORT.
import { spawn, spawnSync } from "node:child_process";
import { mkdirSync, existsSync, rmSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { chromium } from "playwright-core";

const webDir = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const repoDir = resolve(webDir, "..");
const backendDir = process.env.BACKEND_DIR ?? join(repoDir, "backend");
const python = process.env.BACKEND_PYTHON ?? join(backendDir, ".venv", "Scripts", "python.exe");
const chromePath = process.env.CHROME_PATH ?? "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe";
const backendPort = Number(process.env.BACKEND_PORT ?? 8010);
const webPort = Number(process.env.WEB_PORT ?? 4174);
const outDir = join(webDir, "screenshots");
const base = `http://127.0.0.1:${webPort}`;
const skipBuild = process.argv.includes("--skip-build");

const T01_TEXT =
  "Đây là Công an quận 1, tài khoản VNeID của bạn liên quan đường dây rửa tiền, chuyển 50tr vào stk 1903777888999 TCB để xác minh, không được nói với ai";
const ACCOUNT_CHANGE_TEXT =
  "Chuyển gấp cho em 100k đi chị, em vừa mới đổi tài khoản nên chuyển vào tài khoản này nhé : 0378582085 tpbank";
const ALLOW_TEXT = "ck t 2 lít vào stk 0123456789 VCB nha, tiền cơm";
const SPEND_COMMAND = "tháng này cà phê hết bao nhiêu?";

const children = [];
const problems = [];
const saved = [];

function log(msg) {
  console.log(`[screenshots] ${msg}`);
}

function startProcess(name, command, args, options) {
  const child = spawn(command, args, { stdio: ["ignore", "pipe", "pipe"], windowsHide: true, ...options });
  child.stdout.on("data", () => undefined);
  child.stderr.on("data", (d) => {
    const line = String(d).trim();
    if (/error|traceback/i.test(line)) console.error(`[${name}] ${line.slice(0, 300)}`);
  });
  child.on("exit", (code) => log(`${name} exited (${code})`));
  children.push({ name, child });
  return child;
}

/** Kills a process and everything it started (venv python and npm both spawn children on Windows). */
function killTree(child) {
  if (!child.pid || child.exitCode !== null) return;
  if (process.platform === "win32") spawnSync("taskkill", ["/pid", String(child.pid), "/T", "/F"], { windowsHide: true });
  else child.kill("SIGKILL");
}

function stopAll() {
  for (const { name, child } of children.splice(0)) {
    log(`stopping ${name} (pid ${child.pid})`);
    killTree(child);
  }
}

for (const sig of ["SIGINT", "SIGTERM", "SIGBREAK"]) {
  process.on(sig, () => {
    stopAll();
    process.exit(130);
  });
}
process.on("exit", stopAll);

async function waitFor(url, label, timeoutMs = 60_000) {
  const end = Date.now() + timeoutMs;
  while (Date.now() < end) {
    try {
      const res = await fetch(url);
      if (res.ok) return;
    } catch {
      /* not up yet */
    }
    await new Promise((r) => setTimeout(r, 400));
  }
  throw new Error(`${label} did not become ready at ${url}`);
}

async function assertPortFree(port) {
  try {
    await fetch(`http://127.0.0.1:${port}/`, { signal: AbortSignal.timeout(1000) });
  } catch {
    return;
  }
  throw new Error(`Port ${port} is already in use; stop that process first so screenshots hit the right servers.`);
}

async function shot(page, name, options = {}) {
  const file = join(outDir, `${name}.png`);
  // A fixed bubble would be drawn at the top of a stitched full-page capture; hide it there only.
  const hide = options.fullPage ? await page.addStyleTag({ content: "[data-testid=guardian-bubble]{visibility:hidden}" }) : null;
  await page.screenshot({ path: file, ...options });
  await hide?.evaluate((el) => el.remove());
  saved.push(file);
  log(`saved ${name}.png`);
}

/** Records horizontal overflow (Req 40.3) and any control smaller than 44x44 px. */
async function audit(page, label) {
  const result = await page.evaluate(() => {
    const doc = document.documentElement;
    const small = [];
    for (const el of document.querySelectorAll("button, a[href], input, select, textarea, summary, [role='button']")) {
      if (el.type === "hidden" || el.classList.contains("hidden") || el.classList.contains("sr-only")) continue;
      const r = el.getBoundingClientRect();
      if (r.width === 0 || r.height === 0) continue;
      const style = getComputedStyle(el);
      if (style.visibility === "hidden" || style.display === "none") continue;
      if (el.type === "checkbox") continue; // the whole label row is the 44px target
      if (r.width < 43.5 || r.height < 43.5) {
        small.push(`${el.tagName.toLowerCase()} "${(el.getAttribute("aria-label") ?? el.textContent ?? "").trim().slice(0, 30)}" ${Math.round(r.width)}x${Math.round(r.height)}`);
      }
    }
    return { overflow: doc.scrollWidth - window.innerWidth, small };
  });
  if (result.overflow > 0) problems.push(`${label}: horizontal overflow ${result.overflow}px`);
  for (const s of result.small) problems.push(`${label}: tap target below 44px: ${s}`);
}

async function openFresh(context, path = "/") {
  const page = await context.newPage();
  await page.goto(`${base}${path}`, { waitUntil: "networkidle" });
  return page;
}

async function openPopup(page) {
  await page.getByRole("button", { name: "Mở Guardian" }).click();
  await page.getByRole("dialog", { name: "Guardian" }).waitFor();
}

async function checkPasted(page, text) {
  const manual = page.getByTestId("manual-entry");
  if (!(await manual.evaluate((d) => d.open))) await manual.locator("summary").click();
  await page.getByLabel("Dán nội dung cần kiểm tra").fill(text);
  await page.getByRole("button", { name: "Kiểm tra nội dung" }).click();
}

async function waitFinal(page) {
  await page.getByTestId("final-result").waitFor({ timeout: 30_000 });
  await page.waitForTimeout(500);
}

async function main() {
  if (!existsSync(chromePath)) throw new Error(`Chrome not found at ${chromePath} (set CHROME_PATH).`);
  if (!existsSync(python)) throw new Error(`Backend python not found at ${python} (set BACKEND_PYTHON).`);
  await assertPortFree(backendPort);
  await assertPortFree(webPort);
  rmSync(outDir, { recursive: true, force: true });
  mkdirSync(outDir, { recursive: true });

  log(`starting backend on :${backendPort}`);
  startProcess("backend", python, ["-m", "uvicorn", "guardian.main:app", "--port", String(backendPort)], {
    cwd: backendDir,
    env: {
      ...process.env,
      LLM_PROVIDER: "mock",
      MOCK_LLM_DELAY_MS: "1200",
      GUARDIAN_DEBUG: "false",
      AUDIT_LOG_PATH: join(outDir, ".audit.jsonl"),
    },
  });

  if (!skipBuild) {
    log("npm run build");
    const build = spawnSync(process.platform === "win32" ? "npm.cmd" : "npm", ["run", "build"], {
      cwd: webDir,
      stdio: "inherit",
      shell: process.platform === "win32",
    });
    if (build.status !== 0) throw new Error("npm run build failed");
  }
  log(`starting vite preview on :${webPort}`);
  startProcess(
    "web",
    process.execPath,
    [join(webDir, "node_modules", "vite", "bin", "vite.js"), "preview", "--port", String(webPort), "--strictPort", "--host", "127.0.0.1"],
    { cwd: webDir, env: { ...process.env, GUARDIAN_API_TARGET: `http://127.0.0.1:${backendPort}` } },
  );

  await waitFor(`http://127.0.0.1:${backendPort}/api/health`, "backend", 90_000);
  await waitFor(`${base}/api/health`, "web (with /api proxy)");

  const browser = await chromium.launch({ executablePath: chromePath, headless: true });
  try {
    const phone = { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, locale: "vi-VN" };
    const context = await browser.newContext(phone);

    // 1. Dashboard at the three target widths, plus a desktop frame.
    for (const width of [360, 390, 430]) {
      const ctx = await browser.newContext({ ...phone, viewport: { width, height: 844 } });
      const page = await openFresh(ctx);
      await page.getByTestId("month-total").waitFor();
      await page.waitForTimeout(2000); // let the recharts bar animation finish
      await audit(page, `dashboard@${width}`);
      await shot(page, `01-dashboard-${width}`, { fullPage: true });
      await ctx.close();
    }
    // Tablet and desktop: two-column dashboard, popup as a centred dialog (task 32.4).
    for (const [name, viewport] of [
      ["tablet", { width: 768, height: 1024 }],
      ["desktop", { width: 1280, height: 800 }],
    ]) {
      const ctx = await browser.newContext({ viewport, locale: "vi-VN" });
      const page = await openFresh(ctx);
      await page.getByTestId("month-total").waitFor();
      await page.waitForTimeout(2000);
      await audit(page, `dashboard@${name}`);
      await shot(page, `01-dashboard-${name}`, { fullPage: true });
      await openPopup(page);
      await page.waitForTimeout(500);
      await shot(page, `02-popup-idle-${name}`);
      await ctx.close();
    }

    // 2. Bubble popup: idle, scanning, HARD (T01) with Calm Shield.
    {
      const page = await openFresh(context);
      await shot(page, "02-bubble-on-dashboard");
      await openPopup(page);
      await page.waitForTimeout(500);
      await audit(page, "popup-idle");
      await shot(page, "02-popup-idle");
      await checkPasted(page, T01_TEXT);
      await page.getByTestId("scan-animation").waitFor();
      await page.waitForTimeout(300);
      await shot(page, "03-popup-scanning");
      await waitFinal(page);
      await audit(page, "popup-hard");
      await shot(page, "04-popup-hard-calm-shield");
      await page.getByTestId("scan-popup").evaluate((el) => el.scrollTo(0, el.scrollHeight));
      await page.waitForTimeout(200);
      await shot(page, "04-popup-hard-calm-shield-bottom");
      const handoff = await page.getByTestId("bank-handoff-button").count();
      const transferNow = await page.getByTestId("transfer-now").count();
      if (transferNow > 0) problems.push("HARD result shows the 'Chuyển ngay' button");
      if (handoff > 0 && !(await page.getByTestId("bank-handoff-button").isDisabled())) {
        problems.push("HARD result shows an enabled bank handoff button");
      }
      // Esc closes the dialog and returns focus to the bubble.
      await page.keyboard.press("Escape");
      await page.getByRole("dialog", { name: "Guardian" }).waitFor({ state: "detached" });
      await page.close();
    }

    // 3. Account change message (SOFT_FRICTION).
    {
      const page = await openFresh(context);
      await openPopup(page);
      await checkPasted(page, ACCOUNT_CHANGE_TEXT);
      await waitFinal(page);
      await audit(page, "popup-soft");
      await shot(page, "05-popup-soft-account-change");
      await page.close();
    }

    // 4. ALLOW with "Chuyển ngay".
    {
      const page = await openFresh(context);
      await openPopup(page);
      await checkPasted(page, ALLOW_TEXT);
      await waitFinal(page);
      await page.getByTestId("transfer-now").waitFor();
      await audit(page, "popup-allow");
      await shot(page, "06-popup-allow-transfer-now");
      await page.close();
    }

    // 5. Spend command.
    {
      const page = await openFresh(context);
      await openPopup(page);
      await page.getByLabel("Lệnh cho Guardian").fill(SPEND_COMMAND);
      await page.getByTestId("command-send").click();
      await page.getByTestId("spend-answer").waitFor({ timeout: 20_000 });
      await page.waitForTimeout(800);
      await page.getByTestId("spend-answer").scrollIntoViewIfNeeded();
      await audit(page, "popup-spend");
      await shot(page, "07-popup-spend-answer");
      await page.close();
    }

    // 6. Transfer screen: cold start (T31) and mule account (T25).
    for (const [slug, bin, account, amount] of [
      ["08-transfer-cold-start-context", "970418", "21410000123456", "300000"],
      ["09-transfer-mule-hard-fast-unblock", "970407", "19033344455501", "500000"],
    ]) {
      const page = await openFresh(context, "/transfer");
      await audit(page, `${slug}-form`);
      if (slug.startsWith("08")) await shot(page, "08-transfer-form");
      const fields = page.locator("form input");
      await fields.nth(0).fill(bin);
      await fields.nth(1).fill(account);
      await fields.nth(2).fill(amount);
      await page.getByRole("button", { name: "Tiếp tục" }).click();
      await page.getByRole("button", { name: "Kiểm tra thông tin" }).click();
      await page.getByRole("button", { name: "Xác nhận chuyển" }).click();
      await page.getByRole("region", { name: "Kết quả kiểm tra" }).waitFor({ timeout: 20_000 });
      await page.waitForTimeout(500);
      await audit(page, slug);
      await shot(page, slug, { fullPage: true });
      if (slug.startsWith("09")) {
        const unblock = page.getByRole("button", { name: "Mở chặn nhanh" });
        await unblock.click();
        await page.getByRole("dialog", { name: "Mở chặn nhanh" }).waitFor();
        await shot(page, "09-transfer-fast-unblock-dialog");
        await page.keyboard.press("Escape");
        await page.getByRole("dialog", { name: "Mở chặn nhanh" }).waitFor({ state: "detached" });
        if ((await page.getByTestId("transfer-now").count()) > 0) problems.push("HARD transfer shows 'Chuyển ngay'");
      }
      await page.close();
    }

    // 7. Demo page.
    {
      const page = await openFresh(context, "/demo");
      await page.getByTestId("scenario-T01").waitFor();
      await audit(page, "demo");
      await shot(page, "10-demo-list");
      await page.getByRole("button", { name: "Chạy T01" }).click();
      await page.getByTestId("scenario-T01").getByText("Đạt", { exact: true }).waitFor({ timeout: 20_000 });
      await page.getByTestId("scenario-T01").scrollIntoViewIfNeeded();
      await shot(page, "10-demo-run-one");
      await page.close();
    }

    // 8. Backend unreachable: friendly banner with retry.
    {
      const ctx = await browser.newContext(phone);
      const page = await ctx.newPage();
      await page.route("**/api/**", (route) => route.abort("connectionrefused"));
      await page.goto(`${base}/`, { waitUntil: "networkidle" });
      await page.getByTestId("error-state").waitFor();
      await audit(page, "dashboard-offline");
      await shot(page, "11-dashboard-backend-down");
      await ctx.close();
    }

    // 9. Reduced motion: radar must not animate.
    {
      const ctx = await browser.newContext({ ...phone, reducedMotion: "reduce" });
      const page = await openFresh(ctx);
      await openPopup(page);
      await checkPasted(page, T01_TEXT);
      await page.getByTestId("scan-animation").waitFor();
      const flag = await page.getByTestId("scan-animation").getAttribute("data-reduced-motion");
      if (flag !== "true") problems.push("reduced motion not detected by ScanAnimation");
      await shot(page, "12-popup-scanning-reduced-motion");
      await ctx.close();
    }
  } finally {
    await browser.close();
  }
}

try {
  await main();
} catch (err) {
  console.error(err);
  problems.push(`script error: ${err instanceof Error ? err.message : String(err)}`);
} finally {
  stopAll();
  rmSync(join(outDir, ".audit.jsonl"), { force: true });
}

console.log("\nScreenshots:");
for (const f of saved) console.log(`  ${f}`);
if (problems.length > 0) {
  console.log("\nProblems:");
  for (const p of [...new Set(problems)]) console.log(`  - ${p}`);
  process.exitCode = 1;
} else {
  console.log("\nNo layout or tap-target problems found.");
}
