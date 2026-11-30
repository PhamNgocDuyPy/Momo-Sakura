import { createWorker, type Worker } from "tesseract.js";

export const OCR_LANG = "vie";
/** Vietnamese traineddata (committed, ~1.4 MB) and the worker/core copied by `scripts/copy-ocr-assets.mjs`. */
export const OCR_LANG_PATH = "/tessdata";
export const OCR_WORKER_PATH = "/tesseract/worker.min.js";
export const OCR_CORE_PATH = "/tesseract";

let workerPromise: Promise<Worker> | null = null;

/** True when `url` is served as a real file (the dev server answers unknown paths with index.html). */
async function localFileAvailable(url: string): Promise<boolean> {
  try {
    const res = await fetch(url, { method: "HEAD" });
    const type = res.headers?.get?.("content-type") ?? "";
    return res.ok && !type.includes("text/html");
  } catch {
    return false;
  }
}

/** Lazily create one `vie` worker and reuse it. Uses bundled files when present, the CDN otherwise. */
export function getOcrWorker(): Promise<Worker> {
  if (!workerPromise) {
    workerPromise = (async () => {
      const [lang, worker, core] = await Promise.all([
        localFileAvailable(`${OCR_LANG_PATH}/vie.traineddata.gz`),
        localFileAvailable(OCR_WORKER_PATH),
        localFileAvailable(`${OCR_CORE_PATH}/tesseract-core-lstm.wasm.js`),
      ]);
      const options: Record<string, string> = {};
      if (lang) options.langPath = OCR_LANG_PATH;
      // Worker and core are only redirected together, so a half-copied folder cannot break OCR.
      if (worker && core) {
        options.workerPath = OCR_WORKER_PATH;
        options.corePath = OCR_CORE_PATH;
      }
      return createWorker(OCR_LANG, undefined, options);
    })();
    workerPromise.catch(() => {
      workerPromise = null;
    });
  }
  return workerPromise;
}
export async function recognizeText(image: Blob | string | HTMLCanvasElement | HTMLImageElement): Promise<string> {
  const worker = await getOcrWorker();
  const { data } = await worker.recognize(image);
  return data.text;
}

export async function terminateOcrWorker(): Promise<void> {
  const pending = workerPromise;
  workerPromise = null;
  if (pending) {
    try {
      await (await pending).terminate();
    } catch {
      /* already gone */
    }
  }
}
