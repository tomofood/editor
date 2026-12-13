<script setup lang="ts">
import { onMounted, onUnmounted, ref } from "vue";

withDefaults(defineProps<{ visible?: boolean; bottom?: string }>(), {
  visible: true,
  bottom: "16px",
});

// 安卓 WebView 弹出软键盘时布局视口不变，用 visualViewport 把浮动条顶到键盘之上
const keyboardInset = ref(0);
let viewport: typeof window.visualViewport = null;

function syncViewport(): void {
  if (!viewport) return;
  const inset = window.innerHeight - viewport.height - viewport.offsetTop;
  keyboardInset.value = inset > 80 ? Math.round(inset) : 0;
}

onMounted(() => {
  viewport = window.visualViewport;
  if (!viewport) return;
  viewport.addEventListener("resize", syncViewport);
  viewport.addEventListener("scroll", syncViewport);
  syncViewport();
});

onUnmounted(() => {
  viewport?.removeEventListener("resize", syncViewport);
  viewport?.removeEventListener("scroll", syncViewport);
});
</script>

<template>
  <div
    v-show="visible"
    class="ui-floating-bar"
    role="toolbar"
    :style="`--ui-float-bottom: ${bottom}; --ui-kb-inset: ${keyboardInset}px`"
  >
    <slot />
  </div>
</template>

<style scoped>
.ui-floating-bar {
  position: fixed;
  left: 50%;
  bottom: calc(var(--ui-float-bottom, 16px) + env(safe-area-inset-bottom) + var(--ui-kb-inset, 0px));
  z-index: 20;
  display: flex;
  align-items: center;
  gap: 2px;
  padding: 4px;
  transform: translateX(-50%);
  background: rgba(255, 255, 255, 0.9);
  border: 1px solid var(--ui-border-strong);
  border-radius: var(--radius-md);
  box-shadow: var(--shadow-floating);
  backdrop-filter: blur(12px);
}
@supports not (backdrop-filter: blur(12px)) {
  .ui-floating-bar {
    background: rgba(255, 255, 255, 0.96);
  }
}
.ui-floating-bar :slotted(*) {
  flex: none;
}
@media (pointer: coarse) {
  .ui-floating-bar {
    padding: 6px;
    gap: 4px;
    max-width: calc(100vw - 16px);
  }
}
</style>
