<script setup lang="ts">
import { nextTick, ref, watch } from "vue";

import { chooseUnsaved, unsavedState } from "../stores/unsaved";

const dialog = ref<HTMLDialogElement | null>(null);
const saveButton = ref<HTMLButtonElement | null>(null);

watch(
  () => unsavedState.visible,
  async (visible) => {
    await nextTick();
    const element = dialog.value;
    if (!element) return;
    if (visible) {
      if (!element.open) element.showModal();
      saveButton.value?.focus();
    } else if (element.open) {
      element.close();
    }
  },
);
</script>

<template>
  <dialog
    ref="dialog"
    class="ui-dialog"
    aria-labelledby="ui-dialog-title"
    @cancel.prevent="chooseUnsaved('cancel')"
  >
    <div id="ui-dialog-title" class="ui-dialog-title">simpleOffice</div>
    <p class="ui-dialog-message">是否要将更改保存到 “{{ unsavedState.name }}”？</p>
    <div class="ui-dialog-actions">
      <button
        ref="saveButton"
        type="button"
        class="ui-dialog-btn is-primary"
        @click="chooseUnsaved('save')"
      >
        保存
      </button>
      <button type="button" class="ui-dialog-btn" @click="chooseUnsaved('discard')">不保存</button>
      <button type="button" class="ui-dialog-btn" @click="chooseUnsaved('cancel')">取消</button>
    </div>
  </dialog>
</template>

<style scoped>
.ui-dialog {
  width: min(420px, calc(100vw - 32px));
  padding: 0;
  border: 1px solid #c9c9c7;
  border-radius: var(--radius-md);
  background: var(--ui-surface);
  color: var(--ui-text);
  font-family: var(--font-sans);
  box-shadow: 0 16px 48px rgba(15, 15, 15, 0.22);
}
.ui-dialog::backdrop {
  background: rgba(15, 15, 15, 0.28);
}
.ui-dialog-title {
  padding: 9px 14px;
  border-bottom: 1px solid var(--ui-border);
  background: #f3f3f1;
  border-radius: 5px 5px 0 0;
  font-size: 12px;
  font-weight: 600;
  color: var(--ui-text-secondary);
}
.ui-dialog-message {
  margin: 0;
  padding: 24px 20px 20px;
  font-size: 14px;
  line-height: 1.6;
  word-break: break-word;
}
.ui-dialog-actions {
  display: flex;
  justify-content: flex-end;
  gap: 8px;
  padding: 0 16px 16px;
}
.ui-dialog-btn {
  min-width: 82px;
  min-height: 32px;
  padding: 0 14px;
  border: 1px solid #c9c9c7;
  border-radius: 3px;
  background: var(--ui-surface);
  color: var(--ui-text);
  font-size: 13px;
}
.ui-dialog-btn:hover {
  background: var(--ui-hover);
}
.ui-dialog-btn.is-primary {
  border-color: #2f6bff;
  background: #2f6bff;
  color: #ffffff;
}
.ui-dialog-btn.is-primary:hover {
  background: #245be0;
}
@media (pointer: coarse) {
  .ui-dialog-btn {
    min-height: 44px;
  }
}
</style>
