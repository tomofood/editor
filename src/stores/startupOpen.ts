import { invoke } from "@tauri-apps/api/core";
import { listen, type UnlistenFn } from "@tauri-apps/api/event";

import { getFileAdapter } from "../file";
import { toUserMessage } from "../file/errors";
import { detectFormat } from "./document";
import { openByHandle } from "./openFile";
import { showToast } from "./toast";

let draining = false;

function nameOf(uri: string): string {
  let decoded = uri;
  try {
    decoded = decodeURIComponent(uri);
  } catch {
    // 非法转义保持原样，仅用于提示文案。
  }
  return decoded.split(/[\\/]/).pop() || decoded;
}

/**
 * 取走 Rust 侧排队的“打开方式”请求并打开文档。
 * 冷启动与运行中的事件都落到同一队列，事件本身只作提示，避免启动早期丢失。
 */
export async function drainStartupOpen(): Promise<void> {
  if (draining) return;
  draining = true;
  try {
    const uris = await invoke<string[]>("take_pending_open");
    if (!uris.length) return;

    const adapter = await getFileAdapter();
    let opened = false;
    for (const uri of uris) {
      if (opened) {
        showToast("一次只能打开一个文档，其余请求已忽略。");
        break;
      }
      try {
        const handle = await adapter.resolveStartup(uri);
        if (!handle || !detectFormat(handle.name)) {
          showToast(`不支持的文件类型：${handle?.name ?? nameOf(uri)}`, "error");
          continue;
        }
        await openByHandle(handle);
        opened = true;
      } catch (error) {
        showToast(`打开失败：${toUserMessage(error)}`, "error");
      }
    }
  } catch (error) {
    showToast(`打开失败：${toUserMessage(error)}`, "error");
  } finally {
    draining = false;
  }
}

/** 监听运行中再次“打开方式”的请求（Android onNewIntent）。 */
export function listenStartupOpen(): Promise<UnlistenFn> {
  return listen("open-file", () => {
    void drainStartupOpen();
  });
}
