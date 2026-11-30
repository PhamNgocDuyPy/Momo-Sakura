// Copies the OCR runtime into the extension so nothing is downloaded at run time (MV3 forbids remote code):
//   tesseract.js worker, tesseract.js-core (WASM embedded in .wasm.js, LSTM-only builds), Vietnamese traineddata.
import { copyFileSync, existsSync, mkdirSync, statSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const modules = join(root, "node_modules");

/** [source relative to node_modules, destination relative to the extension output folder] */
export const TESSERACT_ASSETS = [
  ["tesseract.js/dist/worker.min.js", "tesseract/worker.min.js"],
  ["tesseract.js-core/tesseract-core-lstm.wasm.js", "tesseract/core/tesseract-core-lstm.wasm.js"],
  ["tesseract.js-core/tesseract-core-simd-lstm.wasm.js", "tesseract/core/tesseract-core-simd-lstm.wasm.js"],
  ["tesseract.js-core/tesseract-core-relaxedsimd-lstm.wasm.js", "tesseract/core/tesseract-core-relaxedsimd-lstm.wasm.js"],
  ["@tesseract.js-data/vie/4.0.0_best_int/vie.traineddata.gz", "tesseract/lang/vie.traineddata.gz"],
];

/** Copies every asset into `outDir`; throws when one is missing. Returns the destination paths. */
export function copyTesseractAssets(outDir) {
  return TESSERACT_ASSETS.map(([from, to]) => {
    const src = join(modules, from);
    if (!existsSync(src) || statSync(src).size === 0) throw new Error(`Missing OCR asset: ${src}. Run npm install.`);
    const dest = join(outDir, to);
    mkdirSync(dirname(dest), { recursive: true });
    copyFileSync(src, dest);
    return dest;
  });
}