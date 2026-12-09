<script setup lang="ts">
import { onMounted, ref } from "vue";
import { ensureIntlSegmenter, segmenterWorks, type SegmenterStatus } from "../env/capabilities";

const appName = "跨平台文本编辑";
const segmenterStatus = ref<SegmenterStatus | "checking">("checking");
const segmenterOk = ref(false);

onMounted(async () => {
  segmenterStatus.value = await ensureIntlSegmenter();
  segmenterOk.value = segmenterWorks();
});
</script>

<template>
  <main class="home">
    <h1>{{ appName }}</h1>
    <p class="hint">项目骨架已就绪，功能开发中。</p>

    <dl class="checks">
      <dt>Intl.Segmenter</dt>
      <dd data-testid="segmenter-status">
        <span v-if="segmenterStatus === 'checking'">检测中…</span>
        <span v-else-if="segmenterStatus === 'native'">原生支持</span>
        <span v-else-if="segmenterStatus === 'polyfilled'">已加载 polyfill</span>
        <span v-else>不可用</span>
        <span class="sep">·</span>
        <span>{{ segmenterOk ? "切分自检通过" : "切分自检失败" }}</span>
      </dd>
    </dl>
  </main>
</template>

<style scoped>
.home {
  max-width: 640px;
  margin: 0 auto;
  padding: 48px 24px;
  text-align: center;
  font-family:
    system-ui,
    -apple-system,
    "Segoe UI",
    "Microsoft YaHei",
    sans-serif;
  color: #1f2328;
}
h1 {
  font-size: 28px;
  font-weight: 600;
  margin: 0 0 12px;
}
.hint {
  color: #656d76;
  margin: 0 0 32px;
}
.checks {
  display: flex;
  justify-content: center;
  gap: 12px;
  margin: 0;
  font-size: 13px;
  color: #656d76;
}
dt {
  font-weight: 600;
}
dd {
  margin: 0;
}
.sep {
  margin: 0 6px;
  color: #d0d7de;
}
</style>
