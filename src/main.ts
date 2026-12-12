import { createApp } from "vue";
import App from "./App.vue";
import "./styles/tokens.css";
import "./styles/base.css";
import { ensureIntlSegmenter } from "./env/capabilities";

async function bootstrap(): Promise<void> {
  // 先补能力再挂载，避免 Univer 等库在缺失 Segmenter 的 WebView 上直接抛错。
  await ensureIntlSegmenter();
  createApp(App).mount("#app");
}

void bootstrap();
