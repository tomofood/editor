<script setup lang="ts">
import { hideToast, toastState } from "../stores/toast";
</script>

<template>
  <Transition name="toast">
    <div
      v-if="toastState.visible"
      class="ui-toast"
      :class="`is-${toastState.kind}`"
      :role="toastState.kind === 'error' ? 'alert' : 'status'"
      aria-live="polite"
      @click="hideToast"
    >
      {{ toastState.message }}
    </div>
  </Transition>
</template>

<style scoped>
.ui-toast {
  position: fixed;
  top: calc(env(safe-area-inset-top) + 56px);
  left: 50%;
  z-index: 60;
  max-width: min(560px, calc(100vw - 32px));
  padding: 8px 16px;
  transform: translateX(-50%);
  border: 1px solid var(--ui-border-strong);
  border-radius: var(--radius-md);
  background: rgba(255, 255, 255, 0.96);
  box-shadow: var(--shadow-floating);
  color: var(--ui-text);
  font-size: 13px;
  line-height: 1.5;
  text-align: center;
  cursor: pointer;
  backdrop-filter: blur(12px);
}
.ui-toast.is-error {
  border-color: #e7b6b3;
  background: #fdf3f2;
  color: var(--ui-danger);
}
.toast-enter-active,
.toast-leave-active {
  transition: opacity 160ms ease, transform 160ms ease;
}
.toast-enter-from,
.toast-leave-to {
  opacity: 0;
  transform: translate(-50%, -4px);
}
@media (pointer: coarse) {
  .ui-toast {
    top: calc(env(safe-area-inset-top) + 64px);
    font-size: 14px;
  }
}
</style>
