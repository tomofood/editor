<script setup lang="ts">
withDefaults(
  defineProps<{
    mode?: "edit" | "preview";
    modeDisabled?: boolean;
    extraLabel?: string;
    extraDisabled?: boolean;
    saving?: boolean;
    saveDisabled?: boolean;
  }>(),
  {
    modeDisabled: false,
    extraDisabled: false,
    saving: false,
    saveDisabled: false,
    mode: undefined,
    extraLabel: undefined,
  },
);

const emit = defineEmits<{
  "update:mode": [mode: "edit" | "preview"];
  save: [];
  extra: [];
}>();
</script>

<template>
  <div class="editor-toolbar">
    <div v-if="mode" class="ui-segmented" role="group" aria-label="模式">
      <button
        type="button"
        :disabled="modeDisabled"
        :class="{ active: mode === 'edit' }"
        @click="emit('update:mode', 'edit')"
      >
        编辑
      </button>
      <button
        type="button"
        :disabled="modeDisabled"
        :class="{ active: mode === 'preview' }"
        @click="emit('update:mode', 'preview')"
      >
        预览
      </button>
    </div>
    <button
      v-if="extraLabel"
      type="button"
      class="ui-text-btn"
      :disabled="extraDisabled"
      @click="emit('extra')"
    >
      {{ extraLabel }}
    </button>
    <button
      type="button"
      class="ui-text-btn"
      :disabled="saving || saveDisabled"
      @click="emit('save')"
    >
      保存
    </button>
  </div>
</template>

<style scoped>
.editor-toolbar {
  display: flex;
  align-items: center;
  gap: 2px;
}
</style>
