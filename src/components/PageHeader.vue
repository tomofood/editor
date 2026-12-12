<script setup lang="ts">
import AppIcon from "./AppIcon.vue";

withDefaults(
  defineProps<{
    title: string;
    dirty?: boolean;
    backLabel?: string;
  }>(),
  { dirty: false, backLabel: "返回" },
);

defineEmits<{ back: [] }>();
</script>

<template>
  <header class="ui-topbar">
    <button type="button" class="ui-back" @click="$emit('back')">
      <AppIcon name="chevron-left" :size="16" />
      <span>{{ backLabel }}</span>
    </button>
    <div class="ui-title">
      <span v-if="dirty" class="ui-dirty" title="未保存">●</span>
      <span class="ui-title-text">{{ title }}</span>
    </div>
    <div class="ui-actions">
      <slot name="actions" />
    </div>
  </header>
</template>

<style scoped>
.ui-topbar {
  display: flex;
  align-items: center;
  gap: var(--space-3);
  height: var(--topbar-h);
  padding: 0 var(--space-4);
  padding-top: env(safe-area-inset-top);
  background: var(--ui-bg);
  border-bottom: 1px solid var(--ui-border);
  flex: none;
}
.ui-back {
  display: inline-flex;
  align-items: center;
  gap: 2px;
  min-height: 32px;
  padding: 0 var(--space-2) 0 0;
  border: none;
  background: transparent;
  color: var(--ui-text-secondary);
  font-size: 13px;
}
.ui-back:hover {
  color: var(--ui-text);
}
.ui-title {
  display: flex;
  align-items: baseline;
  gap: 4px;
  flex: 1;
  min-width: 0;
  padding-left: var(--space-2);
}
.ui-title-text {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  font-size: 14px;
  font-weight: 600;
  color: var(--ui-text);
}
.ui-dirty {
  color: var(--ui-danger);
  font-size: 10px;
}
.ui-actions {
  display: flex;
  align-items: center;
  gap: var(--space-1);
}
@media (pointer: coarse) {
  .ui-topbar {
    height: 56px;
  }
  .ui-back {
    min-height: 44px;
    padding-right: var(--space-3);
  }
}
</style>
