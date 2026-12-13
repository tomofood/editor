import { reactive } from "vue";

export type UnsavedChoice = "save" | "discard" | "cancel";

export const unsavedState = reactive({
  visible: false,
  name: "",
});

let resolver: ((choice: UnsavedChoice) => void) | null = null;

/** 记事本样式三按钮对话框：保存 / 不保存 / 取消。 */
export function confirmUnsaved(name: string): Promise<UnsavedChoice> {
  if (resolver) {
    resolver("cancel");
    resolver = null;
  }
  unsavedState.name = name || "未命名";
  unsavedState.visible = true;
  return new Promise((resolve) => {
    resolver = resolve;
  });
}

export function chooseUnsaved(choice: UnsavedChoice): void {
  const resolve = resolver;
  resolver = null;
  unsavedState.visible = false;
  resolve?.(choice);
}
