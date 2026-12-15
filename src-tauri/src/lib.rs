// Prevents additional console window on Windows in release, DO NOT REMOVE!!
#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

use std::{path::Path, sync::Mutex};

use tauri::{Emitter, Manager};
use tauri_plugin_fs::FsExt;

/// 通过“打开方式”传入、等待前端取走的文档（Windows 命令行路径 / Android content URI）。
#[derive(Default)]
struct PendingOpen(Mutex<Vec<String>>);

const SUPPORTED_EXTENSIONS: [&str; 7] = ["txt", "md", "markdown", "docx", "xlsx", "pptx", "pdf"];

fn is_supported_document(path: &Path) -> bool {
    path.is_file()
        && path
            .extension()
            .and_then(|ext| ext.to_str())
            .is_some_and(|ext| SUPPORTED_EXTENSIONS.contains(&ext.to_ascii_lowercase().as_str()))
}

/// Windows/Linux 由“打开方式”把文件路径作为首个参数传入；其它参数与已删除的文件忽略。
fn startup_args() -> Vec<String> {
    std::env::args_os()
        .skip(1)
        .map(std::path::PathBuf::from)
        .filter(|path| is_supported_document(path))
        .filter_map(|path| path.to_str().map(str::to_string))
        .collect()
}

fn queue_pending_open(app: &tauri::AppHandle, uris: Vec<String>) {
    if uris.is_empty() {
        return;
    }
    if let Some(state) = app.try_state::<PendingOpen>() {
        if let Ok(mut pending) = state.0.lock() {
            pending.extend(uris);
        }
    }
    // 只作“有新请求”的提示；前端收到后统一走 take_pending_open 取走，避免冷启动事件丢失。
    let _ = app.emit("open-file", ());
}

/// 前端挂载后取走排队的打开请求；一次取空，避免重复打开。
#[tauri::command]
fn take_pending_open(state: tauri::State<'_, PendingOpen>) -> Vec<String> {
    state
        .0
        .lock()
        .map(|mut pending| std::mem::take(&mut *pending))
        .unwrap_or_default()
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    let app = tauri::Builder::default()
        .plugin(tauri_plugin_dialog::init())
        .plugin(tauri_plugin_fs::init())
        .plugin(tauri_plugin_android_fs::init())
        .manage(PendingOpen::default())
        .setup(|app| {
            let picked = startup_args();
            // 命令行传入的路径不在 fs 插件静态 scope 内（只有对话框选中的路径会自动加入），
            // 启动时显式放行，保证与“打开”对话框走同一条 FileAdapter 读写链路。
            let scope = app.fs_scope();
            for path in &picked {
                let _ = scope.allow_file(path);
            }
            queue_pending_open(app.handle(), picked);
            Ok(())
        })
        .invoke_handler(tauri::generate_handler![take_pending_open])
        .build(tauri::generate_context!())
        .expect("error while building tauri application");

    app.run(|handle, event| {
        // Android/iOS/macOS 的“打开方式”走 intent/URL 事件；桌面 Windows 走命令行参数。
        #[cfg(any(target_os = "macos", target_os = "ios", target_os = "android"))]
        if let tauri::RunEvent::Opened { urls } = event {
            queue_pending_open(handle, urls.into_iter().map(|url| url.to_string()).collect());
        }
        #[cfg(not(any(target_os = "macos", target_os = "ios", target_os = "android")))]
        {
            let _ = (handle, event);
        }
    });
}
