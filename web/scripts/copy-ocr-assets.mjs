// Copies the self-hosted OCR runtime (tesseract.js worker + LSTM wasm core) into public/tesseract
// so OCR works without a CDN. The Vietnamese traineddata lives in public/tessdata (committed, ~1.4 MB).
// Output is git-ignored (~12 MB). Runs on postinstall, predev and prebuild.
import { copyFileSync, existsSync, mkdirSync, readdirSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const out = join(root, "public", "tesseract");
const worker = join(root, "node_modules", "tesseract.js", "dist", "worker.min.js");
const coreDir = join(root, "node_modules", "tesseract.js-core");

if (!existsSync(worker) || !existsSync(coreDir)) {
  console.warn("[ocr-assets] tesseract.js is not installed yet; skipping copy.");
  process.exit(0);
}
mkdirSync(out, { recursive: true });
copyFileSync(worker, join(out, "worker.min.js"));
// ocr.ts creates the worker in LSTM-only mode, which loads one of these three files depending on the CPU.
const cores = readdirSync(coreDir).filter((f) => /^tesseract-core(-simd|-relaxedsimd)?-lstm\.wasm\.js$/.test(f));
for (const f of cores) copyFileSync(join(coreDir, f), join(out, f));
console.log(`[ocr-assets] copied worker + ${cores.length} core files to public/tesseract`);
