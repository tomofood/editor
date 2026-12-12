<template>
  <footer class="ui-status">
    <span class="ui-status-main"><slot /></span>
  </footer>
</template>

<style scoped>
.ui-status {
  display: flex;
  align-items: center;
  height: var(--statusbar-h);
  padding: 0 var(--space-4);
  padding-bottom: env(safe-area-inset-bottom);
  border-top: 1px solid var(--ui-border);
  color: var(--ui-text-secondary);
  font-size: 12px;
  flex: none;
}
.ui-status-main {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
</style>
