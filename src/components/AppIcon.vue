<script setup lang="ts">
import { computed } from "vue";

export type IconName =
  | "back"
  | "chevron-left"
  | "chevron-right"
  | "more"
  | "plus"
  | "folder"
  | "save"
  | "close"
  | "file-text"
  | "markdown"
  | "docx"
  | "xlsx"
  | "pptx"
  | "pdf"
  | "zoom-in"
  | "zoom-out"
  | "bold"
  | "italic"
  | "underline"
  | "search"
  | "check";

const props = withDefaults(defineProps<{ name: IconName; size?: number }>(), {
  size: 18,
});

const ICONS: Record<IconName, string[]> = {
  back: ["M15 18l-6-6 6-6"],
  "chevron-left": ["M15 18l-6-6 6-6"],
  "chevron-right": ["M9 18l6-6-6-6"],
  more: ["M5 12h.01", "M12 12h.01", "M19 12h.01"],
  plus: ["M12 5v14", "M5 12h14"],
  folder: ["M3 7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"],
  save: ["M5 3h11l3 3v13a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2z", "M8 3v5h7V3", "M8 21v-7h8v7"],
  close: ["M6 6l12 12", "M18 6L6 18"],
  "file-text": ["M6 2h8l4 4v16H6z", "M14 2v5h5", "M9 13h6", "M9 17h6"],
  markdown: ["M6 2h8l4 4v16H6z", "M14 2v5h5", "M8 14v-4l1.5 1.5L11 10v4", "M14 10v4m-1.5-1.5L14 14l1.5-1.5"],
  docx: ["M6 2h8l4 4v16H6z", "M14 2v5h5", "M8.5 12l1 4 1.5-3 1.5 3 1-4"],
  xlsx: ["M6 2h8l4 4v16H6z", "M14 2v5h5", "M9 12h6", "M9 16h6", "M12 12v6"],
  pptx: ["M6 2h8l4 4v16H6z", "M14 2v5h5", "M9 17v-6h2.5a2 2 0 0 1 0 4H9"],
  pdf: ["M6 2h8l4 4v16H6z", "M14 2v5h5", "M9 17v-6h2a2 2 0 0 1 0 4H9", "M14 17v-6h2.5"],
  "zoom-in": ["M11 4a7 7 0 1 0 0 14 7 7 0 0 0 0-14z", "M20 20l-3.5-3.5", "M11 8v6", "M8 11h6"],
  "zoom-out": ["M11 4a7 7 0 1 0 0 14 7 7 0 0 0 0-14z", "M20 20l-3.5-3.5", "M8 11h6"],
  bold: ["M7 5h6a4 4 0 0 1 0 8H7z", "M7 13h7a4 4 0 0 1 0 8H7z"],
  italic: ["M10 5h8", "M6 21h8", "M15 5l-4 16"],
  underline: ["M7 4v7a5 5 0 0 0 10 0V4", "M6 20h12"],
  search: ["M11 4a7 7 0 1 0 0 14 7 7 0 0 0 0-14z", "M20 20l-3.5-3.5"],
  check: ["M5 12l5 5 9-10"],
};

const paths = computed(() => ICONS[props.name] ?? []);
</script>

<template>
  <svg
    :width="size"
    :height="size"
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    stroke-width="1.5"
    stroke-linecap="round"
    stroke-linejoin="round"
    aria-hidden="true"
    focusable="false"
  >
    <path v-for="path in paths" :key="path" :d="path" />
  </svg>
</template>
