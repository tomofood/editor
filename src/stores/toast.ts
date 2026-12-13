import { reactive } from "vue";

export type ToastKind = "info" | "success" | "error";

export const toastState = reactive({
  visible: false,
  message: "",
  kind: "info" as ToastKind,
});

let timer: number | undefined;

/** 顶部轻提示：成功/信息 2.5s，失败 6s；同一时间只显示一条。 */
export function showToast(message: string, kind: ToastKind = "info", duration?: number): void {
  toastState.message = message;
  toastState.kind = kind;
  toastState.visible = true;

  if (timer !== undefined) window.clearTimeout(timer);
  const ms = duration ?? (kind === "error" ? 6000 : 2500);
  timer = window.setTimeout(() => {
    toastState.visible = false;
    timer = undefined;
  }, ms);
}

export function hideToast(): void {
  if (timer !== undefined) window.clearTimeout(timer);
  timer = undefined;
  toastState.visible = false;
}
