<script setup lang="ts">
import { onUnmounted, reactive, watch } from "vue";
import type { Editor } from "@tiptap/core";

import AppIcon from "./AppIcon.vue";

const props = defineProps<{ editor: Editor | null }>();
const emit = defineEmits<{ find: [] }>();

const FONTS = [
  { label: "字体", value: "" },
  { label: "宋体", value: "SimSun" },
  { label: "黑体", value: "SimHei" },
  { label: "楷体", value: "KaiTi" },
  { label: "等线", value: "DengXian" },
];

const SIZES = [
  { label: "字号", value: "" },
  { label: "12", value: "12px" },
  { label: "14", value: "14px" },
  { label: "16", value: "16px" },
  { label: "18", value: "18px" },
  { label: "24", value: "24px" },
];

const ALIGNS = [
  { label: "对齐", value: "" },
  { label: "左对齐", value: "left" },
  { label: "居中", value: "center" },
  { label: "右对齐", value: "right" },
  { label: "两端对齐", value: "justify" },
];

const LINE_HEIGHTS = [
  { label: "行距", value: "" },
  { label: "1.0", value: "1" },
  { label: "1.5", value: "1.5" },
  { label: "2.0", value: "2" },
];

const state = reactive({
  bold: false,
  italic: false,
  underline: false,
  heading: 0,
  bulletList: false,
  orderedList: false,
  fontFamily: "",
  fontSize: "",
  align: "",
  lineHeight: "",
});

/** 编辑器每次事务 / 选区变化后同步按钮与下拉的选中状态。 */
function sync(): void {
  const editor = props.editor;
  if (!editor) return;
  const font = editor.getAttributes("fontStyle");
  const block = editor.isActive("heading") ? "heading" : "paragraph";
  const blockAttrs = editor.getAttributes(block);
  state.bold = editor.isActive("bold");
  state.italic = editor.isActive("italic");
  state.underline = editor.isActive("underline");
  state.heading = editor.isActive("heading", { level: 1 })
    ? 1
    : editor.isActive("heading", { level: 2 })
      ? 2
      : editor.isActive("heading", { level: 3 })
        ? 3
        : 0;
  state.bulletList = editor.isActive("bulletList");
  state.orderedList = editor.isActive("orderedList");
  state.fontFamily = (font.fontFamily as string | null) ?? "";
  state.fontSize = (font.fontSize as string | null) ?? "";
  state.align = (blockAttrs.textAlign as string | null) ?? "";
  state.lineHeight = (blockAttrs.lineHeight as string | null) ?? "";
}

let bound: Editor | null = null;

function bind(editor: Editor | null): void {
  if (bound === editor) return;
  bound?.off("transaction", sync);
  bound?.off("selectionUpdate", sync);
  bound = editor;
  bound?.on("transaction", sync);
  bound?.on("selectionUpdate", sync);
  sync();
}

watch(
  () => props.editor,
  (editor) => bind(editor),
  { immediate: true },
);

onUnmounted(() => {
  bound?.off("transaction", sync);
  bound?.off("selectionUpdate", sync);
  bound = null;
});

function chain() {
  return props.editor?.chain().focus();
}

function toggleBold(): void {
  chain()?.toggleBold().run();
}

function toggleItalic(): void {
  chain()?.toggleItalic().run();
}

function toggleUnderline(): void {
  chain()?.toggleUnderline().run();
}

function toggleHeading(level: 1 | 2 | 3): void {
  chain()?.toggleHeading({ level }).run();
}

function toggleBulletList(): void {
  chain()?.toggleBulletList().run();
}

function toggleOrderedList(): void {
  chain()?.toggleOrderedList().run();
}

function onFont(event: Event): void {
  const value = (event.target as HTMLSelectElement).value;
  if (!value) chain()?.unsetFontFamily().run();
  else chain()?.setFontFamily(value).run();
}

function onSize(event: Event): void {
  const value = (event.target as HTMLSelectElement).value;
  if (!value) chain()?.unsetFontSize().run();
  else chain()?.setFontSize(value).run();
}

function onAlign(event: Event): void {
  const value = (event.target as HTMLSelectElement).value;
  if (!value) chain()?.unsetTextAlign().run();
  else chain()?.setTextAlign(value as "left" | "center" | "right" | "justify").run();
}

function onLineHeight(event: Event): void {
  const value = (event.target as HTMLSelectElement).value;
  const editor = props.editor;
  if (!editor) return;
  const type = editor.isActive("heading") ? "heading" : "paragraph";
  editor
    .chain()
    .focus()
    .updateAttributes(type, { lineHeight: value || null })
    .run();
}
</script>

<template>
  <div class="docx-format" role="toolbar" aria-label="格式">
    <button
      type="button"
      class="fmt-btn"
      :class="{ active: state.bold }"
      aria-label="加粗"
      @click="toggleBold"
    >
      <AppIcon name="bold" :size="16" />
    </button>
    <button
      type="button"
      class="fmt-btn"
      :class="{ active: state.italic }"
      aria-label="斜体"
      @click="toggleItalic"
    >
      <AppIcon name="italic" :size="16" />
    </button>
    <button
      type="button"
      class="fmt-btn"
      :class="{ active: state.underline }"
      aria-label="下划线"
      @click="toggleUnderline"
    >
      <AppIcon name="underline" :size="16" />
    </button>

    <span class="fmt-divider"></span>

    <select class="fmt-select" aria-label="字体" :value="state.fontFamily" @change="onFont">
      <option v-for="font in FONTS" :key="font.value" :value="font.value">{{ font.label }}</option>
    </select>
    <select class="fmt-select" aria-label="字号" :value="state.fontSize" @change="onSize">
      <option v-for="size in SIZES" :key="size.value" :value="size.value">{{ size.label }}</option>
    </select>

    <span class="fmt-divider"></span>

    <button
      v-for="level in [1, 2, 3]"
      :key="level"
      type="button"
      class="fmt-btn is-text"
      :class="{ active: state.heading === level }"
      :aria-label="`标题 ${level}`"
      @click="toggleHeading(level as 1 | 2 | 3)"
    >
      H{{ level }}
    </button>
    <button
      type="button"
      class="fmt-btn is-text"
      :class="{ active: state.bulletList }"
      aria-label="无序列表"
      @click="toggleBulletList"
    >
      ••
    </button>
    <button
      type="button"
      class="fmt-btn is-text"
      :class="{ active: state.orderedList }"
      aria-label="有序列表"
      @click="toggleOrderedList"
    >
      1.
    </button>

    <span class="fmt-divider"></span>

    <select class="fmt-select" aria-label="对齐" :value="state.align" @change="onAlign">
      <option v-for="align in ALIGNS" :key="align.value" :value="align.value">
        {{ align.label }}
      </option>
    </select>
    <select
      class="fmt-select"
      aria-label="行距"
      :value="state.lineHeight"
      @change="onLineHeight"
    >
      <option v-for="item in LINE_HEIGHTS" :key="item.value" :value="item.value">
        {{ item.label }}
      </option>
    </select>

    <span class="fmt-divider"></span>

    <button type="button" class="fmt-btn" aria-label="查找" @click="emit('find')">
      <AppIcon name="search" :size="16" />
    </button>
  </div>
</template>

<style scoped>
.docx-format {
  display: flex;
  align-items: center;
  gap: 2px;
  max-width: 100%;
  overflow-x: auto;
  scrollbar-width: none;
}
.docx-format::-webkit-scrollbar {
  display: none;
}
.fmt-btn {
  display: inline-flex;
  flex: none;
  align-items: center;
  justify-content: center;
  width: 28px;
  height: 28px;
  padding: 0;
  border: none;
  border-radius: var(--radius-sm);
  background: transparent;
  color: var(--ui-text-secondary);
  font-size: 12px;
  font-weight: 500;
}
.fmt-btn.is-text {
  width: 30px;
}
.fmt-btn:hover {
  background: var(--ui-hover);
  color: var(--ui-text);
}
.fmt-btn.active {
  background: var(--ui-active);
  color: var(--ui-text);
}
.fmt-select {
  flex: none;
  height: 28px;
  max-width: 74px;
  padding: 0 2px;
  border: 1px solid transparent;
  border-radius: var(--radius-sm);
  background: transparent;
  color: var(--ui-text-secondary);
  font-size: 12px;
}
.fmt-select:hover {
  border-color: var(--ui-border);
  color: var(--ui-text);
}
.fmt-divider {
  flex: none;
  width: 1px;
  height: 16px;
  margin: 0 2px;
  background: var(--ui-border);
}
@media (pointer: coarse) {
  .fmt-btn {
    width: 40px;
    height: 40px;
  }
  .fmt-btn.is-text {
    width: 42px;
  }
  .fmt-select {
    height: 40px;
    max-width: 86px;
    font-size: 13px;
  }
}
</style>