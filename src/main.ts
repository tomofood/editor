import { createApp } from "vue";
import App from "./App.vue";
import "./styles/tokens.css";
import "./styles/base.css";
import { ensureIntlSegmenter } from "./env/capabilities";

async function bootstrap(): Promise<void> {
  // 先补能力再挂载，避免 Univer 等库在缺失 Segmenter 的 WebView 上直接抛错。
  await ensureIntlSegmenter();
  createApp(App).mount("#app");

  // e2e 构建专用：供 Android 真机 UI 验证直接注入文档，生产构建不包含。
  if (import.meta.env.MODE === "e2e") {
    const store = await import("./stores/document");
    (window as unknown as { __e2e?: unknown }).__e2e = {
      openBinary: store.openBinaryDocument,
      openText: store.openDocument,
      state: store.documentState,
    };
  }
}

void bootstrap();
