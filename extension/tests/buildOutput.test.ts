import { existsSync, mkdtempSync, readFileSync, rmSync, statSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { afterAll, describe, expect, it } from "vitest";
import { TESSERACT_ASSETS, copyTesseractAssets } from "../scripts/tesseract-assets.mjs";

const root = resolve(__dirname, "..");
const manifest = JSON.parse(readFileSync(join(root, "public/manifest.json"), "utf8")) as {
  permissions: string[];
  host_permissions: string[];
  optional_host_permissions: string[];
  content_scripts: { matches: string[] }[];
  commands: Record<string, { suggested_key: { default: string } }>;
  action?: unknown;
};

describe("manifest", () => {
  it("does not require <all_urls> or any broad host permission", () => {
    expect(manifest.permissions).not.toContain("<all_urls>");
    expect(manifest.host_permissions).toEqual(["http://localhost:8000/*"]);
    expect(manifest.content_scripts.flatMap((c) => c.matches)).not.toContain("<all_urls>");
  });
  it("offers <all_urls> only as an optional host permission, and uses activeTab for the default path", () => {
    expect(manifest.optional_host_permissions).toContain("<all_urls>");
    expect(manifest.permissions).toContain("activeTab");
  });
  it("declares the offscreen permission, the toolbar action and the Alt+Shift+G command", () => {
    expect(manifest.permissions).toContain("offscreen");
    expect(manifest.action).toBeDefined();
    expect(manifest.commands["scan-screenshot"]?.suggested_key.default).toBe("Alt+Shift+G");
    expect(manifest.commands["check-selection"]?.suggested_key.default).toBe("Alt+G");
  });
});

describe("bundled OCR assets", () => {
  const out = mkdtempSync(join(tmpdir(), "guardian-ocr-"));
  afterAll(() => rmSync(out, { recursive: true, force: true }));

  it("copies the tesseract worker, WASM core and Vietnamese traineddata into the output", () => {
    const copied = copyTesseractAssets(out);
    expect(copied).toHaveLength(TESSERACT_ASSETS.length);
    for (const rel of [
      "tesseract/worker.min.js",
      "tesseract/core/tesseract-core-lstm.wasm.js",
      "tesseract/core/tesseract-core-simd-lstm.wasm.js",
      "tesseract/core/tesseract-core-relaxedsimd-lstm.wasm.js",
      "tesseract/lang/vie.traineddata.gz",
    ]) {
      expect(statSync(join(out, rel)).size, rel).toBeGreaterThan(50_000);
    }
  });

  it("points tesseract only at extension-local paths (no CDN, no blob worker)", () => {
    const src = readFileSync(join(root, "src/offscreen/main.ts"), "utf8");
    expect(src).toMatch(/workerPath: assetUrl\("worker\.min\.js"\)/);
    expect(src).toMatch(/corePath: assetUrl\("core"\)/);
    expect(src).toMatch(/langPath: assetUrl\("lang"\)/);
    expect(src).toMatch(/workerBlobURL: false/);
    expect(src).not.toMatch(/https?:\/\//);
  });

  it.runIf(existsSync(join(root, "dist/offscreen.html")))("is present in dist after `npm run build`", () => {
    for (const [, to] of TESSERACT_ASSETS) expect(existsSync(join(root, "dist", to)), to).toBe(true);
    expect(existsSync(join(root, "dist/offscreen.html"))).toBe(true);
    const dist = JSON.parse(readFileSync(join(root, "dist/manifest.json"), "utf8")) as typeof manifest;
    expect(dist.permissions).not.toContain("<all_urls>");
  });
});
