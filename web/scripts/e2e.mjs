// End-to-end test for MoMo Guardian (task 33).
//
// Runs the real backend (uvicorn, MockLLM, SQLite store in a temp folder) and the production web build
// (vite preview), then drives installed Chrome with playwright-core through the user journeys below and
// asserts on what the user sees. Every page also fails its step on an uncaught JS error, a console error,
// a 5xx response, or any request that leaves this machine (OCR and fonts must be served locally).
// The last journey loads the real unpacked extension (extension/dist) into Chrome.
//
// Usage (from web/):  node scripts/e2e.mjs [--skip-build]
// Output: web/e2e-out/report.md (+ PNG of the screen when a step fails). Exit code 1 if any step fails.
// Env: CHROME_PATH, BACKEND_PYTHON, E2E_BACKEND_PORT (default 8000, the port the extension may call),
//      E2E_WEB_PORT (default 4183; avoid Fetch "bad ports" such as 4190).
import { spawn, spawnSync } from "node:child_process";
import { existsSync, mkdirSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { chromium } from "playwright-core";
import QRCode from "qrcode";

const webDir = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const repoDir = resolve(webDir, "..");
const backendDir = join(repoDir, "backend");
const extensionDist = join(repoDir, "extension", "dist");
const python = process.env.BACKEND_PYTHON ?? join(backendDir, ".venv", "Scripts", "python.exe");
const chromePath = process.env.CHROME_PATH ?? "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe";
const backendPort = Number(process.env.E2E_BACKEND_PORT ?? 8000);
const webPort = Number(process.env.E2E_WEB_PORT ?? 4183);
const outDir = join(webDir, "e2e-out");
const dataDir = join(tmpdir(), `guardian-e2e-${process.pid}`);
const base = `http://127.0.0.1:${webPort}`;
const skipBuild = process.argv.includes("--skip-build");

const T01_TEXT =
  "Đây là Công an quận 1, tài khoản VNeID của bạn liên quan đường dây rửa tiền, chuyển 50tr vào stk 1903777888999 TCB để xác minh, không được nói với ai";
const ACCOUNT_CHANGE_TEXT =
  "Chuyển gấp cho em 100k đi chị, em vừa mới đổi tài khoản nên chuyển vào tài khoản này nhé : 0378582085 tpbank";
const ALLOW_TEXT = "ck t 2 lít vào stk 0123456789 VCB nha, tiền cơm";
const QR_VALID =
  "00020101021238540010A00000072701240006970436011010123456780208QRIBFTTA530370454061500005802VN62130809tien dien63043FF1";
const QR_BAD_CRC =
  "00020101021238540010A00000072701240006970436011010123456780208QRIBFTTA530370454061500005802VN62130809tien dien63043FF0";

// ---------------------------------------------------------------------------------------------- processes
const children = new Map();
const log = (m) => console.log(`[e2e] ${m}`);

function start(name, command, args, options) {
  const child = spawn(command, args, { stdio: ["ignore", "pipe", "pipe"], windowsHide: true, ...options });
  child.stdout.on("data", (d) => process.env.E2E_VERBOSE && console.log(`[${name}] ${String(d).trim()}`));
  child.on("exit", (code) => children.get(name) === child && log(`${name} exited early (${code})`));
  child.stderr.on("data", (d) => {
    if (process.env.E2E_VERBOSE) console.log(`[${name}!] ${String(d).trim()}`);
    const line = String(d).trim();
    if (/traceback|error/i.test(line) && !/GET|POST/.test(line)) console.error(`[${name}] ${line.slice(0, 300)}`);
  });
  children.set(name, child);
  return child;
}
function kill(name) {
  const child = children.get(name);
  children.delete(name);
  if (!child?.pid || child.exitCode !== null) return;
  if (process.platform === "win32") spawnSync("taskkill", ["/pid", String(child.pid), "/T", "/F"], { windowsHide: true });
  else child.kill("SIGKILL");
}
function stopAll() {
  for (const name of [...children.keys()]) kill(name);
}
for (const sig of ["SIGINT", "SIGTERM", "SIGBREAK"]) process.on(sig, () => (stopAll(), process.exit(130)));
process.on("exit", stopAll);

async function waitUrl(url, label, timeoutMs = 90_000) {
  const end = Date.now() + timeoutMs;
  let last = "no response";
  while (Date.now() < end) {
    try {
      const res = await fetch(url, { signal: AbortSignal.timeout(5000) });
      if (res.ok) return;
      last = `HTTP ${res.status}`;
    } catch (e) {
      last = String(e?.cause?.code ?? e?.message ?? e);
    }
    await new Promise((r) => setTimeout(r, 300));
  }
  throw new Error(`${label} not ready at ${url} (${last})`);
}
async function portFree(port) {
  try {
    await fetch(`http://127.0.0.1:${port}/`, { signal: AbortSignal.timeout(800) });
    return false;
  } catch {
    return true;
  }
}

function startBackend() {
  start("backend", python, ["-m", "uvicorn", "guardian.main:app", "--port", String(backendPort)], {
    cwd: backendDir,
    env: {
      ...process.env,
      LLM_PROVIDER: "mock",
      MOCK_LLM_DELAY_MS: "300",
      GUARDIAN_DEBUG: "false",
      AUDIT_LOG_PATH: join(dataDir, "audit.jsonl"),
      STORE_DB_PATH: join(dataDir, "guardian.db"),
    },
  });
  return waitUrl(`http://127.0.0.1:${backendPort}/api/health`, "backend");
}

// ---------------------------------------------------------------------------------------------- harness
const results = [];
let current = null;

/** Attaches error collectors to a page; problems are charged to the running step. */
function watch(page) {
  page.on("pageerror", (e) => current?.errors.push(`JS error: ${e.message}`));
  page.on("console", (m) => {
    if (m.type() === "error" && !current?.allowConsole?.some((re) => re.test(m.text()))) {
      current?.errors.push(`console.error: ${m.text().slice(0, 200)}`);
    }
  });
  page.on("response", (r) => {
    if (r.status() >= 400 && !current?.allowStatus?.includes(r.status())) current?.errors.push(`HTTP ${r.status()} ${r.url()}`);
  });
  page.on("request", (r) => {
    const u = new URL(r.url());
    if (/^(https?|wss?):$/.test(u.protocol) && !["127.0.0.1", "localhost"].includes(u.hostname)) {
      current?.errors.push(`external request: ${u.origin}${u.pathname}`);
    }
  });
  return page;
}

async function step(name, fn, { allowConsole = [] } = {}) {
  current = { name, errors: [], notes: [], allowConsole };
  const t0 = Date.now();
  try {
    await fn(current);
  } catch (e) {
    current.errors.push(String(e?.message ?? e).split("\n")[0].slice(0, 300));
    const page = current.page;
    if (page && !page.isClosed()) {
      await page.screenshot({ path: join(outDir, `${name.replace(/[^\w-]+/g, "_")}.png`) }).catch(() => undefined);
    }
  }
  const ms = Date.now() - t0;
  const ok = current.errors.length === 0;
  results.push({ name, ok, ms, errors: current.errors, notes: current.notes });
  log(`${ok ? "PASS" : "FAIL"} ${name} (${ms} ms)${ok ? "" : `\n       ${current.errors.join("\n       ")}`}`);
  current = null;
}

function expect(cond, message) {
  if (!cond) throw new Error(message);
}

async function newPage(context, path = "/", s = current) {
  const page = watch(await context.newPage());
  if (s) s.page = page;
  await page.goto(`${base}${path}`, { waitUntil: "networkidle" });
  return page;
}
const openPopup = async (page) => {
  await page.getByRole("button", { name: "Mở Guardian" }).click();
  await page.getByTestId("scan-popup").waitFor();
};
const finalTier = async (page, timeout = 30_000) => {
  await page.getByTestId("final-result").waitFor({ timeout });
  return page.getByTestId("final-result").locator("[data-tier]").first().getAttribute("data-tier");
};
const pasteManually = async (page, text) => {
  await page.getByTestId("manual-entry").locator("summary").click();
  await page.getByLabel("Dán nội dung cần kiểm tra").fill(text);
  await page.getByRole("button", { name: "Kiểm tra nội dung" }).click();
};

/** Renders text as a phone-screenshot-like PNG with real Chrome, for the OCR journey. */
async function textImage(browser, text, file) {
  const ctx = await browser.newContext({ viewport: { width: 720, height: 520 }, deviceScaleFactor: 1 });
  const page = await ctx.newPage();
  await page.setContent(
    `<body style="margin:0;background:#fff;font:34px/1.45 Arial,sans-serif;color:#111;padding:36px">${text}</body>`,
  );
  await page.screenshot({ path: file });
  await ctx.close();
}

// ---------------------------------------------------------------------------------------------- journeys
async function main() {
  for (const [label, p] of [["Chrome", chromePath], ["backend python", python]]) {
    if (!existsSync(p)) throw new Error(`${label} not found at ${p}`);
  }
  if (!(await portFree(backendPort))) {
    throw new Error(`Port ${backendPort} is in use (a dev backend?). Stop it or set E2E_BACKEND_PORT.`);
  }
  if (!(await portFree(webPort))) throw new Error(`Port ${webPort} is in use; set E2E_WEB_PORT.`);
  rmSync(outDir, { recursive: true, force: true });
  mkdirSync(outDir, { recursive: true });
  mkdirSync(dataDir, { recursive: true });

  if (!skipBuild) {
    log("npm run build");
    const b = spawnSync(process.platform === "win32" ? "npm.cmd" : "npm", ["run", "build"], {
      cwd: webDir,
      stdio: "inherit",
      shell: process.platform === "win32",
    });
    if (b.status !== 0) throw new Error("web build failed");
  }
  log(`backend :${backendPort} (store ${dataDir}), web :${webPort}`);
  const backendReady = startBackend();
  start(
    "web",
    process.execPath,
    [join(webDir, "node_modules", "vite", "bin", "vite.js"), "preview", "--port", String(webPort), "--strictPort", "--host", "127.0.0.1"],
    { cwd: webDir, env: { ...process.env, GUARDIAN_API_TARGET: `http://127.0.0.1:${backendPort}` } },
  );
  await backendReady;
  await waitUrl(`${base}/api/health`, "web /api proxy");

  const browser = await chromium.launch({ executablePath: chromePath, headless: true });
  const chromeVersion = browser.version();
  const phone = { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, locale: "vi-VN" };
  const context = await browser.newContext(phone);
  await context.grantPermissions(["clipboard-read", "clipboard-write"], { origin: base });
  let shieldChecks = 0;

  try {
    await step("01 health: store is persistent, LLM is mock", async () => {
      const h = await (await fetch(`http://127.0.0.1:${backendPort}/api/health`)).json();
      expect(h.status === "ok", `status ${h.status}`);
      expect(h.store === "ok", `store ${h.store} (expected SQLite ok)`);
      expect(h.audit === "ok", `audit ${h.audit}`);
      current.notes.push(`llm_provider=${h.llm_provider}`);
    });

    await step("02 dashboard loads, demo shortcut hidden until ?demo=1", async (s) => {
      const page = await newPage(context);
      await page.getByTestId("month-total").waitFor();
      expect((await page.getByText("Kịch bản demo").count()) === 0, "demo shortcut visible without demo mode");
      expect(await page.getByTestId("shield-empty").isVisible(), "empty Shield card has no invitation");
      await page.goto(`${base}/?demo=1`, { waitUntil: "networkidle" });
      expect(await page.getByText("Kịch bản demo").isVisible(), "demo shortcut missing with ?demo=1");
      await page.goto(`${base}/?demo=0`, { waitUntil: "networkidle" });
      expect((await page.getByText("Kịch bản demo").count()) === 0, "?demo=0 did not hide the shortcut");
      await page.close();
      s.page = null;
    });

    await step("03 one tap: copy police scam, 'Dán & kiểm tra' -> HARD_HOLD + Calm Shield + reach-out", async () => {
      const page = await newPage(context);
      await page.evaluate((t) => navigator.clipboard.writeText(t), T01_TEXT);
      await openPopup(page);
      await page.getByTestId("paste-and-check").click();
      const tier = await finalTier(page);
      expect(tier === "HARD_HOLD", `tier ${tier}`);
      expect(await page.getByTestId("calm-banner").isVisible(), "Calm Shield banner missing");
      const hrefs = await page.getByTestId("final-result").locator("a").evaluateAll((as) => as.map((a) => a.getAttribute("href")));
      expect(hrefs.some((h) => h?.startsWith("tel:1900")), `no hotline tel: link (${hrefs.join(", ")})`);
      const sms = hrefs.find((h) => h?.startsWith("sms:"));
      expect(sms, "no 'Nhắn cho ...' sms: link");
      expect(!decodeURIComponent(sms).includes("1903777888999"), "sms text leaks the scam account");
      expect((await page.getByTestId("transfer-now").count()) === 0, "HARD shows 'Chuyển ngay'");
      expect((await page.getByText("Vẫn chuyển sau khi xác minh").count()) === 0, "HARD shows a transfer path");
      await page.keyboard.press("Escape");
      await page.getByTestId("scan-popup").waitFor({ state: "detached" });
      await page.close();
    });

    await step("04 account-change message -> SOFT, pause first, transfer only after cooldown", async () => {
      const page = await newPage(context);
      await openPopup(page);
      await pasteManually(page, ACCOUNT_CHANGE_TEXT);
      const tier = await finalTier(page);
      expect(tier === "SOFT_FRICTION", `tier ${tier}`);
      const text = await page.getByTestId("final-result").innerText();
      expect(/số điện thoại cũ|gọi/i.test(text), "call-back question missing");
      if (await page.getByTestId("calm-continue").count()) await page.getByTestId("calm-continue").click();
      const gated = page.getByRole("button", { name: /Vẫn chuyển sau khi xác minh/ });
      if (await gated.count()) expect(await gated.isDisabled(), "transfer button enabled before cooldown");
      expect(await page.getByTestId("pause-verify").isVisible(), "'Tạm dừng & xác minh' missing");
      await page.close();
    });

    await step("05 everyday transfer message -> ALLOW -> 'Chuyển ngay' prefills transfer -> Flow A", async () => {
      const page = await newPage(context);
      await openPopup(page);
      await pasteManually(page, ALLOW_TEXT);
      const tier = await finalTier(page);
      expect(tier === "ALLOW", `tier ${tier}`);
      await page.getByTestId("transfer-now").click();
      await page.waitForURL(/\/transfer/);
      const values = await page.locator("form input").evaluateAll((els) => els.map((e) => e.value));
      expect(values.some((v) => v.replace(/\D/g, "") === "0123456789"), `account not prefilled (${values.join("|")})`);
      // "2 lít" is slang for 200.000 đ.
      expect(values.some((v) => v.replace(/\D/g, "") === "200000"), `amount not prefilled (${values.join("|")})`);
      await page.getByRole("button", { name: "Tiếp tục" }).click();
      await page.getByRole("button", { name: "Kiểm tra thông tin" }).click();
      await page.getByRole("button", { name: "Xác nhận chuyển" }).click();
      await page.getByRole("region", { name: "Kết quả kiểm tra" }).waitFor({ timeout: 20_000 });
      shieldChecks += 1;
      await page.close();
    });

    await step("06 transfer to a mule account -> HARD_HOLD from Flow A in < 200 ms server time, Fast Unblock", async () => {
      const page = await newPage(context, "/transfer");
      const fields = page.locator("form input");
      await fields.nth(0).fill("970407");
      await fields.nth(1).fill("19033344455501");
      await fields.nth(2).fill("500000");
      await page.getByRole("button", { name: "Tiếp tục" }).click();
      await page.getByRole("button", { name: "Kiểm tra thông tin" }).click();
      const [resp] = await Promise.all([
        page.waitForResponse((r) => r.url().includes("/api/flow-a/check")),
        page.getByRole("button", { name: "Xác nhận chuyển" }).click(),
      ]);
      const timing = resp.request().timing();
      const serverMs = Math.round(timing.responseStart - timing.requestStart);
      current.notes.push(`flow-a request→first byte ${serverMs} ms`);
      expect(serverMs < 200, `Flow A took ${serverMs} ms`);
      const region = page.getByRole("region", { name: "Kết quả kiểm tra" });
      await region.waitFor();
      expect((await region.getAttribute("data-tier")) === "HARD_HOLD", "mule account not held");
      await page.getByRole("button", { name: "Mở chặn nhanh" }).click();
      await page.getByRole("dialog", { name: "Mở chặn nhanh" }).waitFor();
      await page.keyboard.press("Escape");
      expect((await page.getByTestId("transfer-now").count()) === 0, "HARD transfer offers 'Chuyển ngay'");
      shieldChecks += 1;
      await page.close();
    });

    await step("07 assistant commands: ambiguous contact, spend question", async () => {
      const page = await newPage(context);
      await openPopup(page);
      const cmd = page.getByLabel("Lệnh cho Guardian");
      await cmd.fill("chuyển 200k cho Lan");
      await page.getByTestId("command-send").click();
      await page.getByText(/Lan/).nth(1).waitFor({ timeout: 15_000 });
      const pickerText = await page.getByTestId("scan-popup").innerText();
      expect(/Lan nào|chọn/i.test(pickerText), "no contact disambiguation");
      await cmd.fill("tháng này cà phê hết bao nhiêu?");
      await page.getByTestId("command-send").click();
      await page.getByTestId("spend-answer").waitFor({ timeout: 15_000 });
      expect(/đ|₫/.test(await page.getByTestId("spend-answer").innerText()), "spend answer without an amount");
      await page.close();
    });

    const ocrImage = join(outDir, "ocr-input.png");
    await textImage(browser, T01_TEXT, ocrImage);
    await step("08 screenshot OCR in real Chrome (tesseract, Vietnamese, no network) -> not ALLOW", async () => {
      const page = await newPage(context);
      await openPopup(page);
      const t0 = Date.now();
      await page.getByTestId("guardian-file-input").setInputFiles(ocrImage);
      const tier = await finalTier(page, 120_000);
      current.notes.push(`OCR + check ${Date.now() - t0} ms, tier ${tier}`);
      expect(tier === "HARD_HOLD" || tier === "SOFT_FRICTION", `OCR text judged ${tier}`);
      await page.close();
    }, { allowConsole: [/^Warning: Parameter not found/] }); // tesseract core logs these for unused config keys

    for (const [label, payload, want] of [
      ["valid VietQR -> not HARD", QR_VALID, (t) => t !== "HARD_HOLD"],
      ["tampered CRC -> HARD_HOLD", QR_BAD_CRC, (t) => t === "HARD_HOLD"],
    ]) {
      const file = join(outDir, `qr-${payload.slice(-4)}.png`);
      await QRCode.toFile(file, payload, { margin: 4, width: 480, errorCorrectionLevel: "M" });
      await step(`09 QR image upload: ${label}`, async () => {
        const page = await newPage(context);
        await openPopup(page);
        const [chooser] = await Promise.all([
          page.waitForEvent("filechooser", { timeout: 15_000 }),
          page.getByRole("button", { name: "Quét QR" }).click(),
        ]);
        await chooser.setFiles(file);
        const tier = await finalTier(page);
        expect(want(tier), `tier ${tier}`);
        await page.close();
      }, { allowConsole: [/getUserMedia|NotAllowedError|NotFoundError|Requested device not found/i] });
    }

    await step("10 Shield card counts Flow A checks and survives a backend restart (SQLite)", async () => {
      const page = await newPage(context);
      const before = Number(await page.getByTestId("shield-checks").innerText());
      expect(before >= shieldChecks, `Shield card shows ${before}, expected at least ${shieldChecks}`);
      kill("backend");
      await new Promise((r) => setTimeout(r, 800));
      await startBackend();
      await page.reload({ waitUntil: "networkidle" });
      const after = Number(await page.getByTestId("shield-checks").innerText());
      expect(after === before, `after restart ${after}, before ${before}`);
      current.notes.push(`checks=${after}`);
      await page.close();
    });

    await step("11 backend down -> friendly error with retry, recovers", async () => {
      const page = await newPage(context, "/", current);
      await page.route("**/api/**", (r) => r.abort("connectionrefused"));
      await page.reload({ waitUntil: "networkidle" });
      await page.getByTestId("error-state").waitFor();
      await page.unroute("**/api/**");
      await page.getByTestId("error-state").getByRole("button").click();
      await page.getByTestId("month-total").waitFor();
      await page.close();
    }, { allowConsole: [/Failed to load resource|ERR_CONNECTION_REFUSED|net::/i] });

    await step("12 responsive: no horizontal overflow at 360/768/1280, popup is a centred dialog on desktop", async () => {
      for (const width of [360, 768, 1280]) {
        const ctx = await browser.newContext({ viewport: { width, height: 800 }, locale: "vi-VN" });
        const page = watch(await ctx.newPage());
        current.page = page;
        await page.goto(`${base}/`, { waitUntil: "networkidle" });
        await page.getByTestId("month-total").waitFor();
        const overflow = await page.evaluate(() => document.documentElement.scrollWidth - innerWidth);
        expect(overflow <= 0, `${width}px: horizontal overflow ${overflow}px`);
        await openPopup(page);
        await page.waitForTimeout(400);
        const box = await page.getByTestId("scan-popup").boundingBox();
        if (width >= 768) {
          const gapBottom = 800 - (box.y + box.height);
          expect(gapBottom > 16, `${width}px: popup still docked to the bottom`);
          expect(Math.abs(box.x + box.width / 2 - width / 2) < 4, `${width}px: popup not centred`);
        } else {
          expect(box.width <= width, `${width}px: popup wider than the screen`);
        }
        await ctx.close();
      }
    });

    await step("13 keyboard: Esc closes the popup and returns focus to the bubble", async () => {
      const page = await newPage(context);
      await page.getByRole("button", { name: "Mở Guardian" }).focus();
      await page.keyboard.press("Enter");
      await page.getByTestId("scan-popup").waitFor();
      await page.keyboard.press("Escape");
      await page.getByTestId("scan-popup").waitFor({ state: "detached" });
      const focused = await page.evaluate(() => document.activeElement?.getAttribute("aria-label"));
      expect(focused === "Mở Guardian", `focus is on ${focused}`);
      await page.close();
    });
  } finally {
    await context.close();
    await browser.close();
  }

  // ------------------------------------------------------------------------------------------ extension
  await step("14 Chrome extension (real unpacked build) on the demo chat: bubble -> reads chat -> HARD", async () => {
    expect(existsSync(join(extensionDist, "manifest.json")), "extension/dist missing: run npm run build in extension/");
    expect(backendPort === 8000, `extension host permission is localhost:8000, e2e backend is on ${backendPort}`);
    const userDir = join(dataDir, "chrome-profile");
    // Branded Google Chrome no longer loads unpacked extensions from the command line, so this step uses
    // Playwright's Chromium (one-time: npx playwright-core install chromium). Users load dist/ by hand.
    const ctx = await chromium.launchPersistentContext(userDir, {
      channel: "chromium",
      headless: true,
      args: [`--disable-extensions-except=${extensionDist}`, `--load-extension=${extensionDist}`],
      viewport: { width: 1280, height: 800 },
      locale: "vi-VN",
    });
    try {
      let [sw] = ctx.serviceWorkers();
      if (!sw) sw = await ctx.waitForEvent("serviceworker", { timeout: 15_000 });
      current.notes.push(`extension id ${new URL(sw.url()).host}`);
      const page = watch(await ctx.newPage());
      current.page = page;
      await page.goto(`http://localhost:${webPort}/demo-chat.html`, { waitUntil: "networkidle" });
      const bubble = page.getByTestId("guardian-bubble");
      await bubble.waitFor({ timeout: 15_000 });
      await bubble.click();
      await page.getByTestId("read-summary").waitFor({ timeout: 30_000 });
      const summary = await page.getByTestId("read-summary-text").innerText();
      expect(/đã đọc \d+ tin nhắn/i.test(summary), `read summary: ${summary}`);
      const tierEl = page.getByTestId("guardian-dialog").locator("[data-tier]").first();
      await tierEl.waitFor({ timeout: 30_000 });
      const tier = await tierEl.getAttribute("data-tier");
      expect(tier === "HARD_HOLD", `extension verdict ${tier}`);
      // The action bar animates in after the verdict, so wait for it instead of sampling once.
      const primary = page.getByText("Tôi sẽ xác minh trước").first();
      const shown = await primary.waitFor({ state: "visible", timeout: 5_000 }).then(() => true, () => false);
      expect(shown, "primary action missing");
    } finally {
      await ctx.close();
    }
  });

  // ------------------------------------------------------------------------------------------ report
  const failed = results.filter((r) => !r.ok);
  const lines = [
    "# MoMo Guardian – báo cáo E2E",
    "",
    `Chạy lúc ${new Date().toISOString()}. Backend thật (MockLLM, SQLite tạm), bản build production, Chrome ${chromeVersion}.`,
    "",
    `Kết quả: **${results.length - failed.length}/${results.length} bước đạt**.`,
    "",
    "| Bước | Kết quả | Thời gian | Ghi chú |",
    "|---|---|---|---|",
    ...results.map(
      (r) => `| ${r.name} | ${r.ok ? "Đạt" : "Lỗi"} | ${r.ms} ms | ${[...r.notes, ...r.errors].join("; ").replace(/\|/g, "/")} |`,
    ),
    "",
  ];
  writeFileSync(join(outDir, "report.md"), lines.join("\n"), "utf8");
  log(`report: ${join(outDir, "report.md")}`);
  log(`${results.length - failed.length}/${results.length} steps passed`);
  return failed.length === 0;
}

main()
  .then((ok) => {
    stopAll();
    rmSync(dataDir, { recursive: true, force: true });
    process.exit(ok ? 0 : 1);
  })
  .catch((e) => {
    console.error(e);
    stopAll();
    process.exit(1);
  });
