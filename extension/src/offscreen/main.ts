// Offscreen document entry (chrome.offscreen, reason WORKERS). Runs tesseract.js (Vietnamese) and
// jsQR on a screenshot. The worker script, WASM core and `vie` traineddata are bundled in the
// extension (dist/tesseract/*), so nothing is downloaded and the image never leaves the machine.
import jsQR from "jsqr";
import { createWorker, OEM, type Worker as TesseractWorker } from "tesseract.js";
import {
  TESSERACT_DIR,
  isOffscreenScanRequest,
  type OffscreenProgress,
  type ScanImageResult,
} from "../shared/offscreen";
import { scanImage, type Pixels, type ScanDeps } from "./scanImage";

const assetUrl = (path: string): string => chrome.runtime.getURL(`${TESSERACT_DIR}/${path}`);

let progressSink: (percent: number) => void = () => {};
let workerPromise: Promise<TesseractWorker> | null = null;

function getWorker(): Promise<TesseractWorker> {
  workerPromise ??= createWorker("vie", OEM.LSTM_ONLY, {
    // Extension-local files only. MV3 CSP forbids remote code and blob: workers.
    workerPath: assetUrl("worker.min.js"),
    corePath: assetUrl("core"),
    langPath: assetUrl("lang"),
    workerBlobURL: false,
    gzip: true,
    cacheMethod: "none",
    logger: (m: { status?: string; progress?: number }) => {
      if (m.status === "recognizing text" && typeof m.progress === "number") {
        progressSink(Math.round(m.progress * 100));
      }
    },
  });
  return workerPromise;
}

function decodeImage(dataUrl: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error("image-decode"));
    img.src = dataUrl;
  });
}

const deps: ScanDeps = {
  async loadImage(dataUrl) {
    const img = await decodeImage(dataUrl);
    const canvas = document.createElement("canvas");
    canvas.width = img.naturalWidth;
    canvas.height = img.naturalHeight;
    const ctx = canvas.getContext("2d", { willReadFrequently: true });
    if (!ctx) throw new Error("canvas");
    ctx.drawImage(img, 0, 0);
    const image = ctx.getImageData(0, 0, canvas.width, canvas.height);
    return { pixels: { data: image.data, width: image.width, height: image.height }, ocrInput: canvas };
  },
  decodeQr(pixels: Pixels) {
    return jsQR(pixels.data, pixels.width, pixels.height, { inversionAttempts: "attemptBoth" })?.data ?? null;
  },
  async recognize(input, onProgress) {
    progressSink = onProgress;
    const worker = await getWorker();
    const { data } = await worker.recognize(input as HTMLCanvasElement);
    return data.text;
  },
};

chrome.runtime.onMessage.addListener((message: unknown, _sender, sendResponse: (r: ScanImageResult) => void) => {
  if (!isOffscreenScanRequest(message)) return false;
  const { id, dataUrl } = message;
  void scanImage(dataUrl, deps, (percent) => {
    const progress: OffscreenProgress = { target: "background", type: "scan-progress", id, percent };
    void chrome.runtime.sendMessage(progress).catch(() => {});
  }).then(sendResponse);
  return true; // async response
});
