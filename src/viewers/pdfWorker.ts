import { GlobalWorkerOptions } from "pdfjs-dist/legacy/build/pdf.mjs";
import workerSrc from "pdfjs-dist/legacy/build/pdf.worker.min.mjs?url";

/** 仅在浏览器端调用；worker 由 Vite 打包为独立 asset，避免硬编码路径。 */
export function ensurePdfWorker(): void {
  if (!GlobalWorkerOptions.workerSrc) {
    GlobalWorkerOptions.workerSrc = workerSrc;
  }
}
