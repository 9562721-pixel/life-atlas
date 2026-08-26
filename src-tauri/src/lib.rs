mod archive;

use archive::{ArchiveEngine, ArchiveStatus, CommitReceipt, ImportResult};
use serde_json::Value;
use std::path::PathBuf;
use tauri::{AppHandle, Manager};

fn state_dir(app: &AppHandle) -> Result<PathBuf, String> {
    app.path()
        .app_local_data_dir()
        .map_err(|error| format!("无法定位应用状态目录：{error}"))
}

fn default_archive_root(app: &AppHandle) -> Result<PathBuf, String> {
    app.path()
        .document_dir()
        .map(|path| path.join("人生地图").join("我的人生档案"))
        .map_err(|error| format!("无法定位文稿目录：{error}"))
}

fn connected_root(app: &AppHandle) -> Result<PathBuf, String> {
    ArchiveEngine::connected_root(&state_dir(app)?).map_err(|error| error.to_string())
}

#[cfg(debug_assertions)]
pub fn run_storage_probe(spec: &str) -> Result<String, String> {
    #[derive(serde::Deserialize)]
    #[serde(rename_all = "camelCase")]
    struct ProbeSpec {
        operation: String,
        archive_root: PathBuf,
        state_dir: PathBuf,
        owner_name: Option<String>,
        memory: Option<Value>,
    }

    let spec: ProbeSpec = serde_json::from_str(spec).map_err(|error| error.to_string())?;
    let result = match spec.operation.as_str() {
        "create-save" => {
            let owner = spec.owner_name.as_deref().unwrap_or("存储验收用户");
            ArchiveEngine::create(&spec.archive_root, &spec.state_dir, owner)
                .map_err(|error| error.to_string())?;
            let saved = ArchiveEngine::save_memory(
                &spec.archive_root,
                spec.memory.ok_or_else(|| "探针缺少测试记忆".to_string())?,
            )
            .map_err(|error| error.to_string())?;
            serde_json::json!({ "saved": saved })
        }
        "inspect" => {
            let status = ArchiveEngine::bootstrap(&spec.state_dir, &spec.archive_root)
                .map_err(|error| error.to_string())?;
            let memories = ArchiveEngine::list_memories(&spec.archive_root)
                .map_err(|error| error.to_string())?;
            let receipts = ArchiveEngine::list_receipts(&spec.archive_root)
                .map_err(|error| error.to_string())?;
            serde_json::json!({
                "status": status,
                "memories": memories,
                "receipts": receipts,
            })
        }
        _ => return Err("未知的存储探针操作".into()),
    };
    serde_json::to_string(&result).map_err(|error| error.to_string())
}

#[tauri::command]
fn archive_bootstrap(app: AppHandle) -> Result<ArchiveStatus, String> {
    ArchiveEngine::bootstrap(&state_dir(&app)?, &default_archive_root(&app)?)
        .map_err(|error| error.to_string())
}

#[tauri::command]
fn archive_create(
    app: AppHandle,
    display_name: String,
    archive_path: Option<String>,
) -> Result<ArchiveStatus, String> {
    let root = archive_path
        .filter(|value| !value.trim().is_empty())
        .map(PathBuf::from)
        .unwrap_or(default_archive_root(&app)?);
    ArchiveEngine::create(&root, &state_dir(&app)?, &display_name)
        .map_err(|error| error.to_string())
}

#[tauri::command]
fn archive_open(app: AppHandle, archive_path: String) -> Result<ArchiveStatus, String> {
    ArchiveEngine::open(
        &PathBuf::from(archive_path),
        &state_dir(&app)?,
        &default_archive_root(&app)?,
    )
    .map_err(|error| error.to_string())
}

#[tauri::command]
fn archive_list_memories(app: AppHandle) -> Result<Vec<Value>, String> {
    ArchiveEngine::list_memories(&connected_root(&app)?).map_err(|error| error.to_string())
}

#[tauri::command]
fn archive_save_memory(app: AppHandle, memory: Value) -> Result<Value, String> {
    ArchiveEngine::save_memory(&connected_root(&app)?, memory).map_err(|error| error.to_string())
}

#[tauri::command]
fn archive_remove_memory(app: AppHandle, memory_id: String) -> Result<(), String> {
    ArchiveEngine::remove_memory(&connected_root(&app)?, &memory_id)
        .map_err(|error| error.to_string())
}

#[tauri::command]
fn archive_rename_owner(app: AppHandle, display_name: String) -> Result<ArchiveStatus, String> {
    let root = connected_root(&app)?;
    ArchiveEngine::rename_owner(&root, &display_name).map_err(|error| error.to_string())?;
    ArchiveEngine::open(&root, &state_dir(&app)?, &default_archive_root(&app)?)
        .map_err(|error| error.to_string())
}

#[tauri::command]
fn archive_set_visited_provinces(
    app: AppHandle,
    province_names: Vec<String>,
) -> Result<ArchiveStatus, String> {
    ArchiveEngine::set_visited_provinces(&connected_root(&app)?, province_names)
        .map_err(|error| error.to_string())
}

#[tauri::command]
fn archive_list_receipts(app: AppHandle) -> Result<Vec<CommitReceipt>, String> {
    ArchiveEngine::list_receipts(&connected_root(&app)?).map_err(|error| error.to_string())
}

#[tauri::command]
fn archive_import_v15(app: AppHandle, payload: Value) -> Result<ImportResult, String> {
    ArchiveEngine::import_v15(&connected_root(&app)?, payload).map_err(|error| error.to_string())
}

#[tauri::command]
fn archive_restore_latest(app: AppHandle) -> Result<ArchiveStatus, String> {
    let root = connected_root(&app)?;
    ArchiveEngine::restore_latest_recovery(&root).map_err(|error| error.to_string())?;
    ArchiveEngine::bootstrap(&state_dir(&app)?, &default_archive_root(&app)?)
        .map_err(|error| error.to_string())
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .plugin(tauri_plugin_dialog::init())
        .invoke_handler(tauri::generate_handler![
            archive_bootstrap,
            archive_create,
            archive_open,
            archive_list_memories,
            archive_save_memory,
            archive_remove_memory,
            archive_rename_owner,
            archive_set_visited_provinces,
            archive_list_receipts,
            archive_import_v15,
            archive_restore_latest
        ])
        .setup(|app| {
            if cfg!(debug_assertions) {
                app.handle().plugin(
                    tauri_plugin_log::Builder::default()
                        .level(log::LevelFilter::Info)
                        .build(),
                )?;
            }
            Ok(())
        })
        .run(tauri::generate_context!())
        .expect("error while running tauri application");
}
