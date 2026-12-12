<script setup lang="ts">
withDefaults(defineProps<{ visible?: boolean }>(), { visible: true });
</script>

<template>
  <div v-show="visible" class="ui-floating-bar" role="toolbar">
    <slot />
  </div>
</template>

<style scoped>
.ui-floating-bar {
  position: fixed;
  left: 50%;
  bottom: calc(16px + env(safe-area-inset-bottom));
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
@media (pointer: coarse) {
  .ui-floating-bar {
    padding: 6px;
    gap: 4px;
  }
}
</style>
