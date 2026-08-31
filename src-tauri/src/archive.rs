use base64::{Engine as _, engine::general_purpose::STANDARD};
use chrono::{DateTime, Local, SecondsFormat};
use fs2::FileExt;
use serde::{Deserialize, Serialize};
use serde_json::{Map, Value, json};
use sha2::{Digest, Sha256};
use std::{
    collections::{BTreeMap, BTreeSet},
    fs::{self, File, OpenOptions},
    io::Write,
    path::{Path, PathBuf},
};
use thiserror::Error;
use uuid::Uuid;

const ARCHIVE_SCHEMA_VERSION: u32 = 2;
const INDEX_SCHEMA_VERSION: u32 = 1;
const RECEIPT_SCHEMA_VERSION: u32 = 1;
const LOCATOR_FILE: &str = "archive-link.json";

#[derive(Debug, Error)]
pub enum ArchiveError {
    #[error("文件操作失败：{0}")]
    Io(#[from] std::io::Error),
    #[error("档案格式无效：{0}")]
    Json(#[from] serde_json::Error),
    #[error("{0}")]
    Message(String),
}

pub type ArchiveResult<T> = Result<T, ArchiveError>;

#[derive(Clone, Debug, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct Owner {
    pub display_name: String,
}

#[derive(Clone, Debug, Default, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct OnboardingState {
    pub completed_at: Option<String>,
}

#[derive(Clone, Debug, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct Manifest {
    pub schema_version: u32,
    pub archive_id: String,
    pub archive_title: String,
    pub owner: Owner,
    pub created_at: String,
    pub updated_at: String,
    pub last_commit_id: Option<String>,
    pub onboarding: OnboardingState,
}

#[derive(Clone, Debug, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub struct ProvinceRef {
    pub geo_id: String,
    pub display_name: String,
}

#[derive(Clone, Debug, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct Visit {
    pub geo_id: String,
    #[serde(default)]
    pub display_name: String,
    pub recorded_at: String,
}

#[derive(Clone, Debug, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct VisitedDocument {
    pub schema_version: u32,
    pub updated_at: String,
    pub visits: Vec<Visit>,
}

#[derive(Clone, Debug, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct MemoryIndexEntry {
    pub revision: u32,
    pub path: String,
    pub deleted: bool,
    pub province: ProvinceRef,
    pub content_sha256: String,
    pub updated_at: String,
}

#[derive(Clone, Debug, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct MemoryIndex {
    pub schema_version: u32,
    pub updated_at: String,
    pub entries: BTreeMap<String, MemoryIndexEntry>,
}

#[derive(Clone, Debug, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct CurrentPointer {
    pub revision: u32,
    pub content_sha256: String,
    pub deleted: bool,
    pub updated_at: String,
}

#[derive(Clone, Debug, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct CommitReceipt {
    pub schema_version: u32,
    pub commit_id: String,
    pub archive_id: String,
    pub occurred_at: String,
    pub time_zone: String,
    pub action: String,
    pub memory_id: Option<String>,
    pub revision: Option<u32>,
    pub province: Option<ProvinceRef>,
    pub content_sha256: String,
    pub status: String,
}

#[derive(Clone, Debug, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ArchiveLocator {
    pub archive_id: String,
    pub path: String,
    pub display_name_hint: String,
}

#[derive(Clone, Debug, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ArchiveStatus {
    pub mode: String,
    pub persistent: bool,
    pub connected: bool,
    pub needs_setup: bool,
    pub needs_reconnect: bool,
    pub archive_id: String,
    pub owner_name: String,
    pub archive_path: String,
    pub default_archive_path: String,
    pub folder_name: String,
    pub folder_bound: bool,
    pub folder_supported: bool,
    pub personal_count: usize,
    pub onboarding_complete: bool,
    pub visited_province_names: Vec<String>,
    pub last_commit_at: Option<String>,
    pub health: String,
    pub message: String,
}

#[derive(Clone, Debug, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
struct PendingTransaction {
    commit_id: String,
    receipt_path: String,
    current_path: Option<String>,
    old_current: Option<Value>,
    old_index: MemoryIndex,
    old_manifest: Manifest,
    old_visited: VisitedDocument,
}

#[derive(Clone, Debug, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
struct PendingCreation {
    manifest: Manifest,
    visited: VisitedDocument,
    index: MemoryIndex,
    receipt: CommitReceipt,
}

#[derive(Clone, Debug, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
struct ArchivedMedia {
    field: String,
    path: String,
    mime: String,
    bytes: usize,
    sha256: String,
}

#[derive(Clone, Debug, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ImportResult {
    pub imported_count: usize,
    pub skipped_examples: usize,
    pub rejected_count: usize,
    pub import_id: String,
}

#[derive(Clone, Debug, Deserialize)]
#[serde(rename_all = "camelCase")]
struct AdministrativeCatalogue {
    provinces: Vec<AdministrativeProvince>,
}

#[derive(Clone, Debug, Deserialize)]
#[serde(rename_all = "camelCase")]
struct AdministrativeProvince {
    code: String,
    name: String,
    cities: Vec<AdministrativeCity>,
}

#[derive(Clone, Debug, Deserialize)]
#[serde(rename_all = "camelCase")]
struct AdministrativeCity {
    code: String,
    name: String,
    lat: f64,
    lng: f64,
}

pub struct ArchiveEngine;

impl ArchiveEngine {
    pub fn bootstrap(state_dir: &Path, default_root: &Path) -> ArchiveResult<ArchiveStatus> {
        fs::create_dir_all(state_dir)?;
        let locator_path = state_dir.join(LOCATOR_FILE);

        if let Ok(locator) = read_json::<ArchiveLocator>(&locator_path) {
            let root = PathBuf::from(&locator.path);
            recover_initial_creation(&root)?;
            if !root.join("manifest.json").exists() {
                return Ok(disconnected_status(default_root, Some(locator)));
            }
            recover_pending(&root)?;
            let manifest = read_manifest(&root).or_else(|_| {
                Self::restore_latest_recovery(&root)?;
                read_manifest(&root)
            })?;
            if manifest.archive_id != locator.archive_id {
                return Ok(ArchiveStatus {
                    message: "检测到不同的本地档案，请重新选择原档案目录".into(),
                    health: "archive-mismatch".into(),
                    needs_reconnect: true,
                    owner_name: locator.display_name_hint,
                    archive_id: locator.archive_id,
                    archive_path: locator.path,
                    ..empty_status(default_root)
                });
            }
            return status_for_root(&root, default_root).or_else(|_| {
                Self::restore_latest_recovery(&root)?;
                status_for_root(&root, default_root)
            });
        }

        recover_initial_creation(default_root)?;
        if default_root.join("manifest.json").exists() {
            recover_pending(default_root)?;
            let manifest = read_manifest(default_root).or_else(|_| {
                Self::restore_latest_recovery(default_root)?;
                read_manifest(default_root)
            })?;
            write_locator(state_dir, default_root, &manifest)?;
            return status_for_root(default_root, default_root).or_else(|_| {
                Self::restore_latest_recovery(default_root)?;
                status_for_root(default_root, default_root)
            });
        }

        Ok(empty_status(default_root))
    }

    pub fn create(
        root: &Path,
        state_dir: &Path,
        display_name: &str,
    ) -> ArchiveResult<ArchiveStatus> {
        let name = validate_display_name(display_name)?;
        if pending_creation_path(root).is_file() {
            recover_initial_creation(root)?;
            let manifest = read_manifest(root)?;
            write_locator(state_dir, root, &manifest)?;
            return status_for_root(root, root);
        }
        if root.join("manifest.json").exists() {
            return Err(ArchiveError::Message(
                "这个位置已经有一份人生档案，请选择“打开原档案”".into(),
            ));
        }
        if root.exists() && fs::read_dir(root)?.next().is_some() {
            return Err(ArchiveError::Message(
                "所选目录不是空目录，也不是可识别的人生档案".into(),
            ));
        }

        create_archive_dirs(root)?;
        let _lock = lock_archive(root)?;
        let now = now_string();
        let commit_id = Uuid::new_v4().to_string();
        let manifest = Manifest {
            schema_version: ARCHIVE_SCHEMA_VERSION,
            archive_id: Uuid::new_v4().to_string(),
            archive_title: "我的人生档案".into(),
            owner: Owner { display_name: name },
            created_at: now.clone(),
            updated_at: now.clone(),
            last_commit_id: Some(commit_id.clone()),
            onboarding: OnboardingState::default(),
        };
        let visited = empty_visited(&now);
        let index = empty_index(&now);

        let manifest_bytes = serialize_json(&manifest)?;
        let receipt = CommitReceipt {
            schema_version: RECEIPT_SCHEMA_VERSION,
            commit_id,
            archive_id: manifest.archive_id.clone(),
            occurred_at: manifest.created_at.clone(),
            time_zone: local_time_zone(),
            action: "archive.created".into(),
            memory_id: None,
            revision: None,
            province: None,
            content_sha256: sha256_hex(&manifest_bytes),
            status: "verified".into(),
        };
        let creation = PendingCreation {
            manifest: manifest.clone(),
            visited: visited.clone(),
            index: index.clone(),
            receipt: receipt.clone(),
        };
        write_json(&pending_creation_path(root), &creation)?;

        write_json(&root.join("manifest.json"), &manifest)?;
        write_json(&root.join("Config/visited.json"), &visited)?;
        write_json(
            &root.join("Config/preferences.json"),
            &json!({
              "schemaVersion": 1,
              "updatedAt": now,
              "visualSkin": "realist"
            }),
        )?;
        write_json(&root.join("System/memories-index.json"), &index)?;

        write_receipt(root, &receipt)?;
        create_daily_recovery(root, &receipt)?;
        remove_pending(&pending_creation_path(root))?;
        validate_archive_identity(root, &manifest.archive_id)?;
        write_locator(state_dir, root, &manifest)?;
        status_for_root(root, root)
    }

    pub fn open(
        root: &Path,
        state_dir: &Path,
        default_root: &Path,
    ) -> ArchiveResult<ArchiveStatus> {
        recover_initial_creation(root)?;
        recover_pending(root)?;
        let manifest = read_manifest(root).or_else(|_| {
            Self::restore_latest_recovery(root)?;
            read_manifest(root)
        })?;
        if let Ok(existing) = read_json::<ArchiveLocator>(&state_dir.join(LOCATOR_FILE))
            && existing.archive_id != manifest.archive_id
        {
            return Err(ArchiveError::Message(format!(
                "这里是另一份人生档案（{}），不是当前连接的档案",
                manifest.owner.display_name
            )));
        }
        write_locator(state_dir, root, &manifest)?;
        status_for_root(root, default_root)
    }

    pub fn restore_latest_recovery(root: &Path) -> ArchiveResult<()> {
        let recovery_hash = {
            let _lock = lock_archive(root)?;
            let recovery_root = latest_recovery_root(root)?;
            let recovery_bytes = fs::read(recovery_root.join("recovery.json"))?;
            restore_recovery_tree(&recovery_root, &recovery_root, root)?;
            read_manifest(root)?;
            read_index(root)?;
            read_visited(root)?;
            sha256_hex(&recovery_bytes)
        };
        record_archive_action(root, "archive.recovered", recovery_hash)
    }

    pub fn connected_root(state_dir: &Path) -> ArchiveResult<PathBuf> {
        let locator: ArchiveLocator = read_json(&state_dir.join(LOCATOR_FILE))
            .map_err(|_| ArchiveError::Message("原档案暂未连接".into()))?;
        let root = PathBuf::from(locator.path);
        validate_archive_identity(&root, &locator.archive_id)?;
        Ok(root)
    }

    pub fn list_memories(root: &Path) -> ArchiveResult<Vec<Value>> {
        recover_pending(root)?;
        let index = read_index(root)?;
        let mut memories = Vec::new();
        for (memory_id, entry) in index.entries {
            if entry.deleted {
                continue;
            }
            let memory = read_memory_revision(root, &memory_id, &entry)?;
            memories.push(memory);
        }
        memories.sort_by(|a, b| {
            value_string(a, "date")
                .cmp(&value_string(b, "date"))
                .then_with(|| value_string(a, "createdAt").cmp(&value_string(b, "createdAt")))
        });
        Ok(memories)
    }

    pub fn save_memory(root: &Path, memory: Value) -> ArchiveResult<Value> {
        save_memory_with_action(root, memory, None)
    }

    pub fn remove_memory(root: &Path, memory_id: &str) -> ArchiveResult<()> {
        let index = read_index(root)?;
        let entry = index
            .entries
            .get(memory_id)
            .ok_or_else(|| ArchiveError::Message("没有找到这一瞬间".into()))?;
        let mut memory = read_memory_revision(root, memory_id, entry)?;
        memory["_deleted"] = Value::Bool(true);
        save_memory_with_action(root, memory, Some("memory.deleted"))?;
        Ok(())
    }

    pub fn rename_owner(root: &Path, display_name: &str) -> ArchiveResult<ArchiveStatus> {
        let name = validate_display_name(display_name)?;
        let _lock = lock_archive(root)?;
        recover_pending_locked(root)?;
        let old_manifest = read_manifest(root)?;
        if old_manifest.owner.display_name == name {
            return status_for_root(root, root);
        }
        let old_index = read_index(root)?;
        let old_visited = read_visited(root)?;
        let now = now_string();
        let commit_id = Uuid::new_v4().to_string();
        let receipt_path = receipt_relative_path(&commit_id, &now);
        let pending = PendingTransaction {
            commit_id: commit_id.clone(),
            receipt_path: receipt_path.clone(),
            current_path: None,
            old_current: None,
            old_index,
            old_manifest: old_manifest.clone(),
            old_visited,
        };
        let pending_path = pending_path(root, &commit_id);
        write_json(&pending_path, &pending)?;

        let mut manifest = old_manifest;
        manifest.owner.display_name = name;
        manifest.updated_at = now.clone();
        manifest.last_commit_id = Some(commit_id.clone());
        write_json(&root.join("manifest.json"), &manifest)?;
        let bytes = serialize_json(&manifest)?;
        let receipt = CommitReceipt {
            schema_version: RECEIPT_SCHEMA_VERSION,
            commit_id,
            archive_id: manifest.archive_id.clone(),
            occurred_at: now,
            time_zone: local_time_zone(),
            action: "archive.owner-renamed".into(),
            memory_id: None,
            revision: None,
            province: None,
            content_sha256: sha256_hex(&bytes),
            status: "verified".into(),
        };
        write_receipt(root, &receipt)?;
        create_daily_recovery(root, &receipt)?;
        remove_pending(&pending_path)?;
        status_for_root(root, root)
    }

    pub fn set_visited_provinces(
        root: &Path,
        province_names: Vec<String>,
    ) -> ArchiveResult<ArchiveStatus> {
        let _lock = lock_archive(root)?;
        recover_pending_locked(root)?;
        let old_manifest = read_manifest(root)?;
        let old_index = read_index(root)?;
        let old_visited = read_visited(root)?;
        let now = now_string();

        let mut requested = province_names
            .into_iter()
            .filter_map(|name| strict_province_ref(&name))
            .collect::<Vec<_>>();
        requested.sort_by(|a, b| a.geo_id.cmp(&b.geo_id));
        requested.dedup_by(|a, b| a.geo_id == b.geo_id);

        let current_ids = old_visited
            .visits
            .iter()
            .map(|visit| visit.geo_id.as_str())
            .collect::<Vec<_>>();
        let requested_ids = requested
            .iter()
            .map(|province| province.geo_id.as_str())
            .collect::<Vec<_>>();
        if current_ids == requested_ids {
            return status_for_root(root, root);
        }

        let existing_dates = old_visited
            .visits
            .iter()
            .map(|visit| (visit.geo_id.clone(), visit.recorded_at.clone()))
            .collect::<BTreeMap<_, _>>();
        let visited = VisitedDocument {
            schema_version: 1,
            updated_at: now.clone(),
            visits: requested
                .into_iter()
                .map(|province| Visit {
                    recorded_at: existing_dates
                        .get(&province.geo_id)
                        .cloned()
                        .unwrap_or_else(|| now.clone()),
                    geo_id: province.geo_id,
                    display_name: province.display_name,
                })
                .collect(),
        };
        let visited_bytes = serialize_json(&visited)?;
        let commit_id = Uuid::new_v4().to_string();
        let receipt_path = receipt_relative_path(&commit_id, &now);
        let pending = PendingTransaction {
            commit_id: commit_id.clone(),
            receipt_path,
            current_path: None,
            old_current: None,
            old_index,
            old_manifest: old_manifest.clone(),
            old_visited,
        };
        let pending_file = pending_path(root, &commit_id);
        write_json(&pending_file, &pending)?;

        let mut manifest = old_manifest;
        manifest.updated_at = now.clone();
        manifest.last_commit_id = Some(commit_id.clone());
        write_json(&root.join("Config/visited.json"), &visited)?;
        write_json(&root.join("manifest.json"), &manifest)?;

        let receipt = CommitReceipt {
            schema_version: RECEIPT_SCHEMA_VERSION,
            commit_id,
            archive_id: manifest.archive_id,
            occurred_at: now,
            time_zone: local_time_zone(),
            action: "archive.visited-updated".into(),
            memory_id: None,
            revision: None,
            province: None,
            content_sha256: sha256_hex(&visited_bytes),
            status: "verified".into(),
        };
        write_receipt(root, &receipt)?;
        create_daily_recovery(root, &receipt)?;
        remove_pending(&pending_file)?;
        status_for_root(root, root)
    }

    pub fn list_receipts(root: &Path) -> ArchiveResult<Vec<CommitReceipt>> {
        let mut receipts = Vec::new();
        collect_receipts(&root.join("Journal"), &mut receipts)?;
        receipts.sort_by(|a, b| b.occurred_at.cmp(&a.occurred_at));
        Ok(receipts)
    }

    pub fn import_v15(root: &Path, raw: Value) -> ArchiveResult<ImportResult> {
        let import_id = Uuid::new_v4().to_string();
        let import_root = root.join("Recovery/Imports").join(&import_id);
        fs::create_dir_all(&import_root)?;
        write_json(&import_root.join("original.json"), &raw)?;

        let memories = raw
            .get("memories")
            .and_then(Value::as_array)
            .cloned()
            .unwrap_or_default();
        let mut imported_count = 0;
        let mut skipped_examples = 0;
        let mut rejected_count = 0;
        for memory in memories {
            if memory
                .get("isExample")
                .and_then(Value::as_bool)
                .unwrap_or(false)
            {
                skipped_examples += 1;
                continue;
            }
            if validate_memory(&memory).is_err() {
                rejected_count += 1;
                continue;
            }
            match save_memory_with_action(root, memory, Some("memory.imported")) {
                Ok(_) => imported_count += 1,
                Err(_) => rejected_count += 1,
            }
        }

        if let Some(profile) = raw.get("profile") {
            apply_import_profile(root, profile)?;
        }

        record_archive_action(
            root,
            "archive.v15-imported",
            sha256_hex(&serialize_json(&raw)?),
        )?;

        Ok(ImportResult {
            imported_count,
            skipped_examples,
            rejected_count,
            import_id,
        })
    }
}

fn save_memory_with_action(
    root: &Path,
    mut memory: Value,
    action_override: Option<&str>,
) -> ArchiveResult<Value> {
    let _lock = lock_archive(root)?;
    recover_pending_locked(root)?;
    let object = memory
        .as_object_mut()
        .ok_or_else(|| ArchiveError::Message("记忆不是可保存的对象".into()))?;
    normalize_china_location(object)?;
    validate_memory_object(object)?;
    let memory_id = object
        .get("id")
        .and_then(Value::as_str)
        .filter(|value| !value.trim().is_empty())
        .map(str::to_owned)
        .unwrap_or_else(|| Uuid::new_v4().to_string());
    object.insert("id".into(), Value::String(memory_id.clone()));
    let now = now_string();
    if object
        .get("createdAt")
        .and_then(Value::as_str)
        .unwrap_or("")
        .is_empty()
    {
        object.insert("createdAt".into(), Value::String(now.clone()));
    }
    object.insert("updatedAt".into(), Value::String(now.clone()));

    let deleted = object
        .get("_deleted")
        .and_then(Value::as_bool)
        .unwrap_or(false);
    let province = province_ref(object.get("province").and_then(Value::as_str).unwrap_or(""));
    let mut manifest = read_manifest(root)?;
    let mut index = read_index(root)?;
    let mut visited = read_visited(root)?;
    let old_entry = index.entries.get(&memory_id).cloned();
    let revision = old_entry
        .as_ref()
        .map(|entry| entry.revision + 1)
        .unwrap_or(1);
    let action = action_override.unwrap_or(if deleted {
        "memory.deleted"
    } else if old_entry.is_some() {
        "memory.updated"
    } else {
        "memory.created"
    });

    let memory_dir = memory_directory(&memory_id, object);
    let current_relative = format!("{memory_dir}/current.json");
    let current_path = root.join(&current_relative);
    let old_current = read_json::<Value>(&current_path).ok();
    let commit_id = Uuid::new_v4().to_string();
    let receipt_path = receipt_relative_path(&commit_id, &now);
    let pending = PendingTransaction {
        commit_id: commit_id.clone(),
        receipt_path: receipt_path.clone(),
        current_path: Some(current_relative.clone()),
        old_current,
        old_index: index.clone(),
        old_manifest: manifest.clone(),
        old_visited: visited.clone(),
    };
    let pending_file = pending_path(root, &commit_id);
    write_json(&pending_file, &pending)?;

    let story = object
        .get("story")
        .and_then(Value::as_str)
        .unwrap_or("")
        .to_owned();
    let media = archive_embedded_media(root, &memory_id, object)?;
    object.remove("story");
    object.remove("_deleted");
    object.insert("storyFile".into(), Value::String("story.md".into()));
    object.insert("archiveMedia".into(), serde_json::to_value(&media)?);
    object.insert("isExample".into(), Value::Bool(false));

    let revision_relative = format!("{memory_dir}/revisions/{revision:06}");
    let revision_dir = root.join(&revision_relative);
    fs::create_dir_all(&revision_dir)?;
    let memory_bytes = serialize_json(&memory)?;
    atomic_write(&revision_dir.join("memory.json"), &memory_bytes)?;
    atomic_write(&revision_dir.join("story.md"), story.as_bytes())?;
    let content_sha256 = revision_hash(&memory_bytes, story.as_bytes());
    let verified_memory = fs::read(revision_dir.join("memory.json"))?;
    let verified_story = fs::read(revision_dir.join("story.md"))?;
    if revision_hash(&verified_memory, &verified_story) != content_sha256 {
        return Err(ArchiveError::Message(
            "写入后校验失败，上一版本仍然保留".into(),
        ));
    }

    let pointer = CurrentPointer {
        revision,
        content_sha256: content_sha256.clone(),
        deleted,
        updated_at: now.clone(),
    };
    index.updated_at = now.clone();
    index.entries.insert(
        memory_id.clone(),
        MemoryIndexEntry {
            revision,
            path: memory_dir.clone(),
            deleted,
            province: province.clone(),
            content_sha256: content_sha256.clone(),
            updated_at: now.clone(),
        },
    );
    if !deleted
        && !visited
            .visits
            .iter()
            .any(|visit| visit.geo_id == province.geo_id)
    {
        visited.visits.push(Visit {
            geo_id: province.geo_id.clone(),
            display_name: province.display_name.clone(),
            recorded_at: now.clone(),
        });
        visited.visits.sort_by(|a, b| a.geo_id.cmp(&b.geo_id));
    }
    visited.updated_at = now.clone();
    if !deleted && manifest.onboarding.completed_at.is_none() {
        manifest.onboarding.completed_at = Some(now.clone());
    }
    manifest.updated_at = now.clone();
    manifest.last_commit_id = Some(commit_id.clone());

    write_json(&current_path, &pointer)?;
    write_json(&root.join("System/memories-index.json"), &index)?;
    write_json(&root.join("Config/visited.json"), &visited)?;
    write_json(&root.join("manifest.json"), &manifest)?;

    let check_pointer: CurrentPointer = read_json(&current_path)?;
    let check_index = read_index(root)?;
    let check_manifest = read_manifest(root)?;
    if check_pointer.content_sha256 != content_sha256
        || check_index
            .entries
            .get(&memory_id)
            .map(|entry| &entry.content_sha256)
            != Some(&content_sha256)
        || check_manifest.last_commit_id.as_deref() != Some(&commit_id)
    {
        return Err(ArchiveError::Message(
            "提交链回读校验失败，应用将在下次启动恢复上一版本".into(),
        ));
    }

    let receipt = CommitReceipt {
        schema_version: RECEIPT_SCHEMA_VERSION,
        commit_id,
        archive_id: manifest.archive_id,
        occurred_at: now,
        time_zone: local_time_zone(),
        action: action.into(),
        memory_id: Some(memory_id),
        revision: Some(revision),
        province: Some(province),
        content_sha256,
        status: "verified".into(),
    };
    write_json(&root.join(receipt_path), &receipt)?;
    let verified_receipt: CommitReceipt = read_json(&root.join(receipt_relative_path(
        &receipt.commit_id,
        &receipt.occurred_at,
    )))?;
    if verified_receipt.status != "verified" {
        return Err(ArchiveError::Message("提交凭证校验失败".into()));
    }
    create_daily_recovery(root, &receipt)?;
    remove_pending(&pending_file)?;

    let entry = read_index(root)?
        .entries
        .get(receipt.memory_id.as_deref().unwrap_or_default())
        .cloned()
        .ok_or_else(|| ArchiveError::Message("提交完成后索引缺失".into()))?;
    read_memory_revision(
        root,
        receipt.memory_id.as_deref().unwrap_or_default(),
        &entry,
    )
}

fn validate_display_name(value: &str) -> ArchiveResult<String> {
    let trimmed = value.trim();
    if trimmed.is_empty() {
        return Err(ArchiveError::Message("请先写下你的名字或昵称".into()));
    }
    if trimmed.chars().any(char::is_control) {
        return Err(ArchiveError::Message("名字中包含不可见字符".into()));
    }
    if trimmed.chars().count() > 24 {
        return Err(ArchiveError::Message("名字最多使用24个字符".into()));
    }
    Ok(trimmed.to_owned())
}

fn validate_memory(value: &Value) -> ArchiveResult<()> {
    let object = value
        .as_object()
        .ok_or_else(|| ArchiveError::Message("记忆不是可保存的对象".into()))?;
    validate_memory_object(object)
}

fn validate_memory_object(object: &Map<String, Value>) -> ArchiveResult<()> {
    let city = object
        .get("city")
        .and_then(Value::as_str)
        .unwrap_or("")
        .trim();
    let title = object
        .get("oneLine")
        .or_else(|| object.get("title"))
        .and_then(Value::as_str)
        .unwrap_or("")
        .trim();
    if city.is_empty() && title.is_empty() {
        return Err(ArchiveError::Message("记忆至少需要一个地点或一句话".into()));
    }
    Ok(())
}

fn administrative_catalogue() -> ArchiveResult<AdministrativeCatalogue> {
    serde_json::from_str(include_str!(
        "../../src/data/china-administrative-divisions.generated.json"
    ))
    .map_err(ArchiveError::from)
}

fn short_place_name(value: &str) -> String {
    let mut name = value.trim().to_owned();
    for suffix in ["特别行政区", "自治州", "自治区", "地区", "省", "市", "盟"] {
        if name.ends_with(suffix) {
            name.truncate(name.len() - suffix.len());
            break;
        }
    }
    name
}

fn normalize_china_location(object: &mut Map<String, Value>) -> ArchiveResult<()> {
    let country = object
        .get("country")
        .and_then(Value::as_str)
        .unwrap_or("中国");
    if !(country.contains('中') && country.contains('国')) {
        return Ok(());
    }

    let deleted = object
        .get("_deleted")
        .and_then(Value::as_bool)
        .unwrap_or(false);
    let catalogue = administrative_catalogue()?;
    let requested_province_code = object
        .get("provinceCode")
        .and_then(Value::as_str)
        .unwrap_or("")
        .trim();
    let requested_province_name = object
        .get("province")
        .and_then(Value::as_str)
        .unwrap_or("")
        .trim();
    let province_prefix = province_code(requested_province_name);
    let province = catalogue.provinces.iter().find(|province| {
        (!requested_province_code.is_empty()
            && (province.code == requested_province_code
                || province.code.starts_with(requested_province_code)))
            || province_prefix
                .map(|prefix| province.code.starts_with(prefix))
                .unwrap_or(false)
    });
    let Some(province) = province else {
        if deleted {
            return Ok(());
        }
        return Err(ArchiveError::Message(
            "省份无效，请从省级地区列表中重新选择".into(),
        ));
    };

    let requested_city_code = object
        .get("cityCode")
        .and_then(Value::as_str)
        .unwrap_or("")
        .trim();
    let requested_city_name = object
        .get("city")
        .and_then(Value::as_str)
        .unwrap_or("")
        .trim();
    let city_query = short_place_name(requested_city_name);
    let city_matches = province
        .cities
        .iter()
        .filter(|city| {
            (!requested_city_code.is_empty() && city.code == requested_city_code)
                || (!city_query.is_empty()
                    && (short_place_name(&city.name) == city_query
                        || (city_query.chars().count() >= 2 && city.name.starts_with(&city_query))))
        })
        .collect::<Vec<_>>();
    if city_matches.len() != 1 {
        if deleted {
            return Ok(());
        }
        return Err(ArchiveError::Message(format!(
            "城市与{}不匹配，请重新选择",
            province.name
        )));
    }
    let city = city_matches[0];
    object.insert("provinceCode".into(), Value::String(province.code.clone()));
    object.insert("province".into(), Value::String(province.name.clone()));
    object.insert("cityCode".into(), Value::String(city.code.clone()));
    object.insert("city".into(), Value::String(city.name.clone()));
    object.insert("lat".into(), json!(city.lat));
    object.insert("lng".into(), json!(city.lng));
    Ok(())
}

fn create_archive_dirs(root: &Path) -> ArchiveResult<()> {
    for relative in [
        "Config",
        "Archive/China",
        "Archive/World",
        "Media",
        "Journal",
        "Recovery/Daily",
        "Recovery/Imports",
        "Recovery/Pending",
        "System",
    ] {
        fs::create_dir_all(root.join(relative))?;
    }
    Ok(())
}

fn lock_archive(root: &Path) -> ArchiveResult<File> {
    fs::create_dir_all(root.join("System"))?;
    let file = OpenOptions::new()
        .create(true)
        .read(true)
        .write(true)
        .open(root.join("System/archive.lock"))?;
    file.try_lock_exclusive()
        .map_err(|_| ArchiveError::Message("档案正在被另一个窗口写入，请稍后再试".into()))?;
    Ok(file)
}

fn atomic_write(path: &Path, bytes: &[u8]) -> ArchiveResult<()> {
    if let Some(parent) = path.parent() {
        fs::create_dir_all(parent)?;
    }
    atomicwrites::AtomicFile::new(path, atomicwrites::OverwriteBehavior::AllowOverwrite)
        .write(|file| {
            file.write_all(bytes)?;
            file.sync_all()
        })
        .map_err(|error| ArchiveError::Message(format!("无法安全写入 {}：{error}", path.display())))
}

fn write_json<T: Serialize>(path: &Path, value: &T) -> ArchiveResult<()> {
    atomic_write(path, &serialize_json(value)?)
}

fn serialize_json<T: Serialize>(value: &T) -> ArchiveResult<Vec<u8>> {
    let mut bytes = serde_json::to_vec_pretty(value)?;
    bytes.push(b'\n');
    Ok(bytes)
}

fn read_json<T: for<'de> Deserialize<'de>>(path: &Path) -> ArchiveResult<T> {
    Ok(serde_json::from_slice(&fs::read(path)?)?)
}

fn read_manifest(root: &Path) -> ArchiveResult<Manifest> {
    let manifest: Manifest = read_json(&root.join("manifest.json"))?;
    if manifest.schema_version != ARCHIVE_SCHEMA_VERSION || manifest.archive_id.trim().is_empty() {
        return Err(ArchiveError::Message(
            "manifest.json版本或档案编号无效".into(),
        ));
    }
    validate_display_name(&manifest.owner.display_name)?;
    Ok(manifest)
}

fn read_index(root: &Path) -> ArchiveResult<MemoryIndex> {
    let index: MemoryIndex = read_json(&root.join("System/memories-index.json"))?;
    if index.schema_version != INDEX_SCHEMA_VERSION {
        return Err(ArchiveError::Message("记忆索引版本无效".into()));
    }
    Ok(index)
}

fn read_visited(root: &Path) -> ArchiveResult<VisitedDocument> {
    read_json(&root.join("Config/visited.json"))
}

fn empty_index(now: &str) -> MemoryIndex {
    MemoryIndex {
        schema_version: INDEX_SCHEMA_VERSION,
        updated_at: now.into(),
        entries: BTreeMap::new(),
    }
}

fn empty_visited(now: &str) -> VisitedDocument {
    VisitedDocument {
        schema_version: 1,
        updated_at: now.into(),
        visits: Vec::new(),
    }
}

fn validate_archive_identity(root: &Path, expected_id: &str) -> ArchiveResult<()> {
    if !root.exists() {
        return Err(ArchiveError::Message("原档案目录不存在".into()));
    }
    let manifest = read_manifest(root)?;
    if manifest.archive_id != expected_id {
        return Err(ArchiveError::Message(
            "所选目录不是原来连接的人生档案".into(),
        ));
    }
    Ok(())
}

fn write_locator(state_dir: &Path, root: &Path, manifest: &Manifest) -> ArchiveResult<()> {
    fs::create_dir_all(state_dir)?;
    write_json(
        &state_dir.join(LOCATOR_FILE),
        &ArchiveLocator {
            archive_id: manifest.archive_id.clone(),
            path: root.to_string_lossy().into_owned(),
            display_name_hint: manifest.owner.display_name.clone(),
        },
    )
}

fn status_for_root(root: &Path, default_root: &Path) -> ArchiveResult<ArchiveStatus> {
    let manifest = read_manifest(root)?;
    let index = read_index(root)?;
    let receipts = ArchiveEngine::list_receipts(root)?;
    let visited = read_visited(root)?;
    let last_commit_at = receipts.first().map(|receipt| receipt.occurred_at.clone());
    Ok(ArchiveStatus {
        mode: "native".into(),
        persistent: true,
        connected: true,
        needs_setup: false,
        needs_reconnect: false,
        archive_id: manifest.archive_id,
        owner_name: manifest.owner.display_name,
        archive_path: root.to_string_lossy().into_owned(),
        default_archive_path: default_root.to_string_lossy().into_owned(),
        folder_name: root
            .file_name()
            .and_then(|value| value.to_str())
            .unwrap_or("我的人生档案")
            .into(),
        folder_bound: true,
        folder_supported: true,
        personal_count: index
            .entries
            .values()
            .filter(|entry| !entry.deleted)
            .count(),
        onboarding_complete: manifest.onboarding.completed_at.is_some(),
        visited_province_names: visited
            .visits
            .into_iter()
            .filter_map(|visit| {
                let name = visit.display_name.trim().to_owned();
                (!name.is_empty()).then_some(name)
            })
            .collect(),
        last_commit_at,
        health: "verified".into(),
        message: "已连接 · 最近提交已校验".into(),
    })
}

fn empty_status(default_root: &Path) -> ArchiveStatus {
    ArchiveStatus {
        mode: "native".into(),
        persistent: false,
        connected: false,
        needs_setup: true,
        needs_reconnect: false,
        archive_id: String::new(),
        owner_name: String::new(),
        archive_path: String::new(),
        default_archive_path: default_root.to_string_lossy().into_owned(),
        folder_name: String::new(),
        folder_bound: false,
        folder_supported: true,
        personal_count: 0,
        onboarding_complete: false,
        visited_province_names: Vec::new(),
        last_commit_at: None,
        health: "setup-required".into(),
        message: "尚未建立正式档案".into(),
    }
}

fn disconnected_status(default_root: &Path, locator: Option<ArchiveLocator>) -> ArchiveStatus {
    let mut status = empty_status(default_root);
    status.needs_setup = false;
    status.needs_reconnect = true;
    status.health = "archive-disconnected".into();
    status.message = "原档案暂未连接".into();
    if let Some(locator) = locator {
        status.archive_id = locator.archive_id;
        status.owner_name = locator.display_name_hint;
        status.archive_path = locator.path;
    }
    status
}

fn now_string() -> String {
    Local::now().to_rfc3339_opts(SecondsFormat::Secs, false)
}

fn local_time_zone() -> String {
    iana_time_zone::get_timezone().unwrap_or_else(|_| Local::now().offset().to_string())
}

fn sha256_hex(bytes: &[u8]) -> String {
    hex::encode(Sha256::digest(bytes))
}

fn revision_hash(memory: &[u8], story: &[u8]) -> String {
    let mut hasher = Sha256::new();
    hasher.update(memory);
    hasher.update(b"\n---story.md---\n");
    hasher.update(story);
    hex::encode(hasher.finalize())
}

fn receipt_relative_path(commit_id: &str, occurred_at: &str) -> String {
    let parsed = DateTime::parse_from_rfc3339(occurred_at).ok();
    let year = parsed
        .as_ref()
        .map(|value| value.format("%Y").to_string())
        .unwrap_or_else(|| "unknown".into());
    let month = parsed
        .as_ref()
        .map(|value| value.format("%m").to_string())
        .unwrap_or_else(|| "unknown".into());
    format!("Journal/{year}/{month}/commit_{commit_id}.json")
}

fn write_receipt(root: &Path, receipt: &CommitReceipt) -> ArchiveResult<()> {
    let path = root.join(receipt_relative_path(
        &receipt.commit_id,
        &receipt.occurred_at,
    ));
    write_json(&path, receipt)?;
    let check: CommitReceipt = read_json(&path)?;
    if check.commit_id != receipt.commit_id || check.status != "verified" {
        return Err(ArchiveError::Message("提交凭证回读失败".into()));
    }
    Ok(())
}

fn create_daily_recovery(root: &Path, receipt: &CommitReceipt) -> ArchiveResult<()> {
    let day = DateTime::parse_from_rfc3339(&receipt.occurred_at)
        .map(|value| value.format("%Y-%m-%d").to_string())
        .unwrap_or_else(|_| Local::now().format("%Y-%m-%d").to_string());
    let recovery_root = root.join("Recovery/Daily").join(&day);
    fs::create_dir_all(&recovery_root)?;
    for relative in [
        "manifest.json",
        "Config/visited.json",
        "Config/preferences.json",
        "System/memories-index.json",
    ] {
        let source = root.join(relative);
        if source.is_file() {
            atomic_write(&recovery_root.join(relative), &fs::read(source)?)?;
        }
    }
    snapshot_current_pointers(root, &root.join("Archive"), &recovery_root)?;
    write_json(
        &recovery_root.join("recovery.json"),
        &json!({
            "schemaVersion": 1,
            "archiveId": receipt.archive_id,
            "commitId": receipt.commit_id,
            "occurredAt": receipt.occurred_at,
            "contentSha256": receipt.content_sha256,
        }),
    )?;
    prune_daily_recovery(root, 30)
}

fn snapshot_current_pointers(root: &Path, path: &Path, recovery_root: &Path) -> ArchiveResult<()> {
    if !path.exists() {
        return Ok(());
    }
    for entry in fs::read_dir(path)? {
        let path = entry?.path();
        if path.is_dir() {
            snapshot_current_pointers(root, &path, recovery_root)?;
        } else if path.file_name().and_then(|value| value.to_str()) == Some("current.json") {
            let relative = path
                .strip_prefix(root)
                .map_err(|_| ArchiveError::Message("恢复点路径无效".into()))?;
            atomic_write(&recovery_root.join(relative), &fs::read(path)?)?;
        }
    }
    Ok(())
}

fn prune_daily_recovery(root: &Path, keep_days: i64) -> ArchiveResult<()> {
    let daily = root.join("Recovery/Daily");
    let cutoff = Local::now().date_naive() - chrono::Duration::days(keep_days);
    for entry in fs::read_dir(daily)? {
        let entry = entry?;
        if !entry.path().is_dir() {
            continue;
        }
        let Some(name) = entry.file_name().to_str().map(str::to_owned) else {
            continue;
        };
        let Ok(date) = chrono::NaiveDate::parse_from_str(&name, "%Y-%m-%d") else {
            continue;
        };
        if date < cutoff {
            fs::remove_dir_all(entry.path())?;
        }
    }
    Ok(())
}

fn latest_recovery_root(root: &Path) -> ArchiveResult<PathBuf> {
    let daily = root.join("Recovery/Daily");
    let mut candidates = fs::read_dir(&daily)?
        .filter_map(Result::ok)
        .map(|entry| entry.path())
        .filter(|path| path.is_dir() && path.join("recovery.json").is_file())
        .collect::<Vec<_>>();
    candidates.sort();
    candidates
        .pop()
        .ok_or_else(|| ArchiveError::Message("没有可用的本地恢复点".into()))
}

fn restore_recovery_tree(base: &Path, path: &Path, root: &Path) -> ArchiveResult<()> {
    for entry in fs::read_dir(path)? {
        let path = entry?.path();
        if path.is_dir() {
            restore_recovery_tree(base, &path, root)?;
            continue;
        }
        if path.file_name().and_then(|value| value.to_str()) == Some("recovery.json") {
            continue;
        }
        let relative = path
            .strip_prefix(base)
            .map_err(|_| ArchiveError::Message("恢复文件路径无效".into()))?;
        atomic_write(&root.join(relative), &fs::read(path)?)?;
    }
    Ok(())
}

fn record_archive_action(root: &Path, action: &str, content_sha256: String) -> ArchiveResult<()> {
    let _lock = lock_archive(root)?;
    recover_pending_locked(root)?;
    let old_manifest = read_manifest(root)?;
    let old_index = read_index(root)?;
    let old_visited = read_visited(root)?;
    let now = now_string();
    let commit_id = Uuid::new_v4().to_string();
    let receipt_path = receipt_relative_path(&commit_id, &now);
    let pending = PendingTransaction {
        commit_id: commit_id.clone(),
        receipt_path,
        current_path: None,
        old_current: None,
        old_index,
        old_manifest: old_manifest.clone(),
        old_visited,
    };
    let pending_file = pending_path(root, &commit_id);
    write_json(&pending_file, &pending)?;

    let mut manifest = old_manifest;
    manifest.updated_at = now.clone();
    manifest.last_commit_id = Some(commit_id.clone());
    write_json(&root.join("manifest.json"), &manifest)?;
    let receipt = CommitReceipt {
        schema_version: RECEIPT_SCHEMA_VERSION,
        commit_id,
        archive_id: manifest.archive_id,
        occurred_at: now,
        time_zone: local_time_zone(),
        action: action.into(),
        memory_id: None,
        revision: None,
        province: None,
        content_sha256,
        status: "verified".into(),
    };
    write_receipt(root, &receipt)?;
    create_daily_recovery(root, &receipt)?;
    remove_pending(&pending_file)
}

fn collect_receipts(path: &Path, output: &mut Vec<CommitReceipt>) -> ArchiveResult<()> {
    if !path.exists() {
        return Ok(());
    }
    for entry in fs::read_dir(path)? {
        let entry = entry?;
        let path = entry.path();
        if path.is_dir() {
            collect_receipts(&path, output)?;
        } else if path.extension().and_then(|value| value.to_str()) == Some("json") {
            output.push(read_json(&path)?);
        }
    }
    Ok(())
}

fn pending_path(root: &Path, commit_id: &str) -> PathBuf {
    root.join("Recovery/Pending")
        .join(format!("transaction_{commit_id}.json"))
}

fn pending_creation_path(root: &Path) -> PathBuf {
    root.join("Recovery/Pending/archive-creation.json")
}

fn recover_initial_creation(root: &Path) -> ArchiveResult<()> {
    let marker = pending_creation_path(root);
    if !marker.is_file() {
        return Ok(());
    }
    create_archive_dirs(root)?;
    let _lock = lock_archive(root)?;
    let creation: PendingCreation = read_json(&marker)?;
    write_json(&root.join("manifest.json"), &creation.manifest)?;
    write_json(&root.join("Config/visited.json"), &creation.visited)?;
    write_json(
        &root.join("Config/preferences.json"),
        &json!({
            "schemaVersion": 1,
            "updatedAt": creation.manifest.updated_at,
            "visualSkin": "realist"
        }),
    )?;
    write_json(&root.join("System/memories-index.json"), &creation.index)?;
    write_receipt(root, &creation.receipt)?;
    create_daily_recovery(root, &creation.receipt)?;
    remove_pending(&marker)
}

fn remove_pending(path: &Path) -> ArchiveResult<()> {
    if path.exists() {
        fs::remove_file(path)?;
    }
    Ok(())
}

fn recover_pending(root: &Path) -> ArchiveResult<()> {
    let _lock = lock_archive(root)?;
    recover_pending_locked(root)
}

fn recover_pending_locked(root: &Path) -> ArchiveResult<()> {
    let pending_dir = root.join("Recovery/Pending");
    if !pending_dir.exists() {
        return Ok(());
    }
    for entry in fs::read_dir(&pending_dir)? {
        let path = entry?.path();
        if path.extension().and_then(|value| value.to_str()) != Some("json") {
            continue;
        }
        let pending: PendingTransaction = read_json(&path)?;
        if root.join(&pending.receipt_path).exists() {
            remove_pending(&path)?;
            continue;
        }
        if let Some(current_relative) = &pending.current_path {
            let current_path = root.join(current_relative);
            if let Some(old_current) = &pending.old_current {
                write_json(&current_path, old_current)?;
            } else if current_path.exists() {
                fs::remove_file(current_path)?;
            }
        }
        write_json(&root.join("System/memories-index.json"), &pending.old_index)?;
        write_json(&root.join("Config/visited.json"), &pending.old_visited)?;
        write_json(&root.join("manifest.json"), &pending.old_manifest)?;
        remove_pending(&path)?;
    }
    Ok(())
}

fn memory_directory(memory_id: &str, object: &Map<String, Value>) -> String {
    let country = object
        .get("country")
        .and_then(Value::as_str)
        .unwrap_or("中国");
    let province = object.get("province").and_then(Value::as_str).unwrap_or("");
    if country.contains('中') && country.contains('国') {
        let code = province_code(province).unwrap_or("_unmapped");
        format!("Archive/China/{code}/memories/{memory_id}")
    } else {
        let key = sha256_hex(format!("{country}|{province}").as_bytes());
        format!("Archive/World/{}/memories/{memory_id}", &key[..12])
    }
}

fn province_ref(name: &str) -> ProvinceRef {
    if let Some(province) = strict_province_ref(name) {
        return province;
    }
    let display_name = if name.trim().is_empty() {
        "未注明省份"
    } else {
        name.trim()
    }
    .to_owned();
    let geo_id = province_code(name)
        .map(|code| format!("cn:province:{code}"))
        .unwrap_or_else(|| {
            format!(
                "place:province:{}",
                &sha256_hex(name.trim().as_bytes())[..12]
            )
        });
    ProvinceRef {
        geo_id,
        display_name,
    }
}

fn strict_province_ref(name: &str) -> Option<ProvinceRef> {
    province_definition(name).map(|(code, display_name)| ProvinceRef {
        geo_id: format!("cn:province:{code}"),
        display_name: display_name.into(),
    })
}

fn province_code(name: &str) -> Option<&'static str> {
    province_definition(name).map(|(code, _)| code)
}

fn province_definition(name: &str) -> Option<(&'static str, &'static str)> {
    let value = name.trim();
    [
        ("北京", "北京市", "11"),
        ("天津", "天津市", "12"),
        ("河北", "河北省", "13"),
        ("山西", "山西省", "14"),
        ("内蒙古", "内蒙古自治区", "15"),
        ("辽宁", "辽宁省", "21"),
        ("吉林", "吉林省", "22"),
        ("黑龙江", "黑龙江省", "23"),
        ("上海", "上海市", "31"),
        ("江苏", "江苏省", "32"),
        ("浙江", "浙江省", "33"),
        ("安徽", "安徽省", "34"),
        ("福建", "福建省", "35"),
        ("江西", "江西省", "36"),
        ("山东", "山东省", "37"),
        ("河南", "河南省", "41"),
        ("湖北", "湖北省", "42"),
        ("湖南", "湖南省", "43"),
        ("广东", "广东省", "44"),
        ("广西", "广西壮族自治区", "45"),
        ("海南", "海南省", "46"),
        ("重庆", "重庆市", "50"),
        ("四川", "四川省", "51"),
        ("贵州", "贵州省", "52"),
        ("云南", "云南省", "53"),
        ("西藏", "西藏自治区", "54"),
        ("陕西", "陕西省", "61"),
        ("甘肃", "甘肃省", "62"),
        ("青海", "青海省", "63"),
        ("宁夏", "宁夏回族自治区", "64"),
        ("新疆", "新疆维吾尔自治区", "65"),
        ("台湾", "台湾省", "71"),
        ("香港", "香港特别行政区", "81"),
        ("澳门", "澳门特别行政区", "82"),
    ]
    .into_iter()
    .find_map(|(short, full, code)| (value == short || value == full).then_some((code, full)))
}

fn archive_embedded_media(
    root: &Path,
    memory_id: &str,
    object: &mut Map<String, Value>,
) -> ArchiveResult<Vec<ArchivedMedia>> {
    let mut archived = Vec::new();
    for field in ["cover", "coverOriginal"] {
        let Some(raw) = object.get(field).and_then(Value::as_str).map(str::to_owned) else {
            continue;
        };
        if !raw.starts_with("data:") {
            continue;
        }
        let Some((header, payload)) = raw.split_once(',') else {
            return Err(ArchiveError::Message("照片数据格式无效".into()));
        };
        if !header.ends_with(";base64") {
            return Err(ArchiveError::Message("照片不是可识别的base64数据".into()));
        }
        let mime = header
            .trim_start_matches("data:")
            .trim_end_matches(";base64")
            .to_owned();
        let bytes = STANDARD
            .decode(payload)
            .map_err(|_| ArchiveError::Message("照片base64解码失败".into()))?;
        if bytes.len() > 100 * 1024 * 1024 {
            return Err(ArchiveError::Message(
                "单张照片超过100MB，尚未写入档案".into(),
            ));
        }
        let hash = sha256_hex(&bytes);
        let extension = match mime.as_str() {
            "image/png" => "png",
            "image/webp" => "webp",
            "image/heic" | "image/heif" => "heic",
            _ => "jpg",
        };
        let relative = format!("Media/{memory_id}/{hash}.{extension}");
        let path = root.join(&relative);
        if !path.exists() {
            atomic_write(&path, &bytes)?;
        }
        object.insert(field.into(), Value::String(relative.clone()));
        archived.push(ArchivedMedia {
            field: field.into(),
            path: relative,
            mime,
            bytes: bytes.len(),
            sha256: hash,
        });
    }
    Ok(archived)
}

fn read_memory_revision(
    root: &Path,
    memory_id: &str,
    entry: &MemoryIndexEntry,
) -> ArchiveResult<Value> {
    let revision_dir = root
        .join(&entry.path)
        .join("revisions")
        .join(format!("{:06}", entry.revision));
    let memory_bytes = fs::read(revision_dir.join("memory.json"))?;
    let story_bytes = fs::read(revision_dir.join("story.md"))?;
    if revision_hash(&memory_bytes, &story_bytes) != entry.content_sha256 {
        return Err(ArchiveError::Message(format!(
            "记忆 {memory_id} 的校验值不一致"
        )));
    }
    let mut memory: Value = serde_json::from_slice(&memory_bytes)?;
    let object = memory
        .as_object_mut()
        .ok_or_else(|| ArchiveError::Message("记忆文件不是对象".into()))?;
    object.insert(
        "story".into(),
        Value::String(String::from_utf8_lossy(&story_bytes).into_owned()),
    );
    object.remove("storyFile");
    object.remove("archiveMedia");
    restore_media_for_ui(root, object)?;
    Ok(memory)
}

fn restore_media_for_ui(root: &Path, object: &mut Map<String, Value>) -> ArchiveResult<()> {
    for field in ["cover", "coverOriginal"] {
        let Some(relative) = object.get(field).and_then(Value::as_str).map(str::to_owned) else {
            continue;
        };
        if relative.trim().is_empty() || relative.starts_with("data:") || relative.starts_with('/')
        {
            continue;
        }
        let path = root.join(&relative);
        if !path.exists() {
            continue;
        }
        let bytes = fs::read(&path)?;
        let mime = match path
            .extension()
            .and_then(|value| value.to_str())
            .unwrap_or("")
        {
            "png" => "image/png",
            "webp" => "image/webp",
            "heic" => "image/heic",
            _ => "image/jpeg",
        };
        object.insert(
            field.into(),
            Value::String(format!("data:{mime};base64,{}", STANDARD.encode(bytes))),
        );
    }
    Ok(())
}

fn value_string(value: &Value, key: &str) -> String {
    value
        .get(key)
        .and_then(Value::as_str)
        .unwrap_or("")
        .to_owned()
}

fn apply_import_profile(root: &Path, profile: &Value) -> ArchiveResult<()> {
    let _lock = lock_archive(root)?;
    recover_pending_locked(root)?;
    let mut manifest = read_manifest(root)?;
    let mut visited = read_visited(root)?;
    let now = now_string();
    let names = profile
        .get("visitedProvinceNames")
        .and_then(Value::as_array)
        .cloned()
        .unwrap_or_default();
    let mut existing: BTreeSet<String> = visited
        .visits
        .iter()
        .map(|visit| visit.geo_id.clone())
        .collect();
    for name in names.iter().filter_map(Value::as_str) {
        let Some(province) = strict_province_ref(name) else {
            continue;
        };
        if existing.insert(province.geo_id.clone()) {
            visited.visits.push(Visit {
                geo_id: province.geo_id,
                display_name: province.display_name,
                recorded_at: now.clone(),
            });
        }
    }
    visited.visits.sort_by(|a, b| a.geo_id.cmp(&b.geo_id));
    visited.updated_at = now.clone();
    if profile
        .get("onboardingComplete")
        .and_then(Value::as_bool)
        .unwrap_or(false)
        && manifest.onboarding.completed_at.is_none()
    {
        manifest.onboarding.completed_at = Some(now.clone());
    }
    manifest.updated_at = now.clone();
    write_json(&root.join("Config/visited.json"), &visited)?;
    write_json(&root.join("manifest.json"), &manifest)?;
    if let Some(skin) = profile.get("visualSkin").and_then(Value::as_str) {
        write_json(
            &root.join("Config/preferences.json"),
            &json!({ "schemaVersion": 1, "updatedAt": now, "visualSkin": skin }),
        )?;
    }
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;
    use tempfile::tempdir;

    fn sample_memory(id: &str, province: &str) -> Value {
        json!({
          "id": id,
          "city": "广州",
          "province": province,
          "country": "中国",
          "lat": 23.1291,
          "lng": 113.2644,
          "date": "2026-08",
          "dateLabel": "2026年8月",
          "title": "海风停了一会。",
          "oneLine": "海风停了一会。",
          "story": "这是正文。",
          "tags": [],
          "people": [],
          "emotion": [],
          "cover": "",
          "retrospections": [],
          "isExample": false
        })
    }

    #[test]
    fn creates_and_reopens_one_owner_archive() {
        let dir = tempdir().unwrap();
        let root = dir.path().join("我的人生档案");
        let state = dir.path().join("state");
        let status = ArchiveEngine::create(&root, &state, " Leven ").unwrap();
        assert_eq!(status.owner_name, "Leven");
        assert!(status.connected);
        let archive_id = status.archive_id.clone();
        let reopened = ArchiveEngine::bootstrap(&state, &root).unwrap();
        assert_eq!(reopened.archive_id, archive_id);
        assert_eq!(reopened.owner_name, "Leven");
    }

    #[test]
    fn interrupted_first_creation_finishes_on_next_launch() {
        let dir = tempdir().unwrap();
        let root = dir.path().join("我的人生档案");
        let state = dir.path().join("state");
        ArchiveEngine::create(&root, &state, "小林").unwrap();
        let manifest = read_manifest(&root).unwrap();
        let visited = read_visited(&root).unwrap();
        let index = read_index(&root).unwrap();
        let receipt = ArchiveEngine::list_receipts(&root)
            .unwrap()
            .into_iter()
            .find(|receipt| receipt.action == "archive.created")
            .unwrap();
        write_json(
            &pending_creation_path(&root),
            &PendingCreation {
                manifest,
                visited,
                index,
                receipt,
            },
        )
        .unwrap();
        fs::remove_file(root.join("manifest.json")).unwrap();
        fs::remove_file(root.join("System/memories-index.json")).unwrap();

        let reopened = ArchiveEngine::bootstrap(&state, &root).unwrap();
        assert_eq!(reopened.owner_name, "小林");
        assert!(!pending_creation_path(&root).exists());
        assert!(root.join("System/memories-index.json").is_file());
    }

    #[test]
    fn save_reopen_and_receipt_are_one_verified_chain() {
        let dir = tempdir().unwrap();
        let root = dir.path().join("archive");
        let state = dir.path().join("state");
        ArchiveEngine::create(&root, &state, "小林").unwrap();
        ArchiveEngine::save_memory(&root, sample_memory("memory-1", "广东省")).unwrap();
        let memories = ArchiveEngine::list_memories(&root).unwrap();
        assert_eq!(memories.len(), 1);
        assert_eq!(memories[0]["story"], "这是正文。");
        let receipts = ArchiveEngine::list_receipts(&root).unwrap();
        let saved = receipts
            .iter()
            .find(|receipt| receipt.action == "memory.created")
            .unwrap();
        assert_eq!(saved.province.as_ref().unwrap().geo_id, "cn:province:44");
        assert_eq!(saved.status, "verified");
        assert_eq!(memories[0]["provinceCode"], "440000");
        assert_eq!(memories[0]["cityCode"], "440100");
        let reopened = ArchiveEngine::bootstrap(&state, &root).unwrap();
        assert_eq!(reopened.personal_count, 1);
    }

    #[test]
    fn delete_hides_memory_after_reopen_and_keeps_a_verified_receipt() {
        let dir = tempdir().unwrap();
        let root = dir.path().join("archive");
        let state = dir.path().join("state");
        ArchiveEngine::create(&root, &state, "小林").unwrap();
        ArchiveEngine::save_memory(&root, sample_memory("memory-delete", "广东省")).unwrap();

        ArchiveEngine::remove_memory(&root, "memory-delete").unwrap();

        assert!(ArchiveEngine::list_memories(&root).unwrap().is_empty());
        let deleted = ArchiveEngine::list_receipts(&root)
            .unwrap()
            .into_iter()
            .find(|receipt| receipt.action == "memory.deleted")
            .unwrap();
        assert_eq!(deleted.memory_id.as_deref(), Some("memory-delete"));
        assert_eq!(deleted.status, "verified");
        let reopened = ArchiveEngine::bootstrap(&state, &root).unwrap();
        assert_eq!(reopened.personal_count, 0);
    }

    #[test]
    fn rename_keeps_archive_identity() {
        let dir = tempdir().unwrap();
        let root = dir.path().join("archive");
        let state = dir.path().join("state");
        let first = ArchiveEngine::create(&root, &state, "小林").unwrap();
        let renamed = ArchiveEngine::rename_owner(&root, "林先生").unwrap();
        assert_eq!(first.archive_id, renamed.archive_id);
        assert_eq!(renamed.owner_name, "林先生");
        assert!(
            ArchiveEngine::list_receipts(&root)
                .unwrap()
                .iter()
                .any(|receipt| receipt.action == "archive.owner-renamed")
        );
    }

    #[test]
    fn onboarding_places_are_persisted_before_the_first_memory() {
        let dir = tempdir().unwrap();
        let root = dir.path().join("archive");
        let state = dir.path().join("state");
        let first = ArchiveEngine::create(&root, &state, "小林").unwrap();

        let updated = ArchiveEngine::set_visited_provinces(
            &root,
            vec!["广东".into(), "福建省".into(), "广东省".into()],
        )
        .unwrap();
        assert_eq!(first.archive_id, updated.archive_id);
        assert_eq!(updated.visited_province_names, vec!["福建省", "广东省"]);
        assert!(!updated.onboarding_complete);
        assert_eq!(updated.personal_count, 0);

        let reopened = ArchiveEngine::bootstrap(&state, &root).unwrap();
        assert_eq!(reopened.visited_province_names, vec!["福建省", "广东省"]);
        assert!(
            ArchiveEngine::list_receipts(&root)
                .unwrap()
                .iter()
                .any(|receipt| receipt.action == "archive.visited-updated")
        );
    }

    #[test]
    fn pending_transaction_rolls_back_without_false_receipt() {
        let dir = tempdir().unwrap();
        let root = dir.path().join("archive");
        let state = dir.path().join("state");
        ArchiveEngine::create(&root, &state, "小林").unwrap();
        ArchiveEngine::save_memory(&root, sample_memory("memory-1", "广东省")).unwrap();
        let old_manifest = read_manifest(&root).unwrap();
        let old_index = read_index(&root).unwrap();
        let old_visited = read_visited(&root).unwrap();
        let current_path = "Archive/China/44/memories/memory-1/current.json";
        let old_current: Value = read_json(&root.join(current_path)).unwrap();
        let commit_id = Uuid::new_v4().to_string();
        let pending = PendingTransaction {
            commit_id: commit_id.clone(),
            receipt_path: format!("Journal/2099/01/commit_{commit_id}.json"),
            current_path: Some(current_path.into()),
            old_current: Some(old_current.clone()),
            old_index: old_index.clone(),
            old_manifest: old_manifest.clone(),
            old_visited: old_visited.clone(),
        };
        write_json(&pending_path(&root, &commit_id), &pending).unwrap();
        write_json(&root.join(current_path), &json!({"revision": 999, "contentSha256": "bad", "deleted": false, "updatedAt": now_string()})).unwrap();
        recover_pending(&root).unwrap();
        let restored: Value = read_json(&root.join(current_path)).unwrap();
        assert_eq!(restored, old_current);
        assert_eq!(
            read_manifest(&root).unwrap().last_commit_id,
            old_manifest.last_commit_id
        );
    }

    #[test]
    fn imports_v15_without_example_pages() {
        let dir = tempdir().unwrap();
        let root = dir.path().join("archive");
        let state = dir.path().join("state");
        ArchiveEngine::create(&root, &state, "小林").unwrap();
        let mut example = sample_memory("example", "黑龙江省");
        example["isExample"] = Value::Bool(true);
        let result = ArchiveEngine::import_v15(
            &root,
            json!({
              "kind": "travel-archive",
              "version": 1,
              "profile": {"onboardingComplete": true, "visitedProvinceNames": ["广东", "福建"]},
              "memories": [sample_memory("mine", "广东省"), example]
            }),
        )
        .unwrap();
        assert_eq!(result.imported_count, 1);
        assert_eq!(result.skipped_examples, 1);
        assert_eq!(ArchiveEngine::list_memories(&root).unwrap().len(), 1);
        assert!(
            root.join(format!(
                "Recovery/Imports/{}/original.json",
                result.import_id
            ))
            .exists()
        );
        assert!(
            ArchiveEngine::list_receipts(&root)
                .unwrap()
                .iter()
                .any(|receipt| receipt.action == "archive.v15-imported")
        );
    }

    #[test]
    fn daily_recovery_repairs_a_corrupted_index() {
        let dir = tempdir().unwrap();
        let root = dir.path().join("archive");
        let state = dir.path().join("state");
        ArchiveEngine::create(&root, &state, "小林").unwrap();
        ArchiveEngine::save_memory(&root, sample_memory("memory-1", "广东省")).unwrap();
        let recovery_day = root
            .join("Recovery/Daily")
            .join(Local::now().format("%Y-%m-%d").to_string());
        assert!(recovery_day.join("recovery.json").is_file());
        assert!(recovery_day.join("System/memories-index.json").is_file());

        atomic_write(&root.join("System/memories-index.json"), b"{broken").unwrap();
        let repaired = ArchiveEngine::bootstrap(&state, &root).unwrap();
        assert_eq!(repaired.owner_name, "小林");
        assert_eq!(repaired.personal_count, 1);
        assert_eq!(ArchiveEngine::list_memories(&root).unwrap().len(), 1);
        assert!(
            ArchiveEngine::list_receipts(&root)
                .unwrap()
                .iter()
                .any(|receipt| receipt.action == "archive.recovered")
        );
    }

    #[test]
    fn embedded_photo_moves_into_media_folder() {
        let dir = tempdir().unwrap();
        let root = dir.path().join("archive");
        let state = dir.path().join("state");
        ArchiveEngine::create(&root, &state, "小林").unwrap();
        let mut memory = sample_memory("photo", "广东省");
        memory["cover"] = Value::String(format!(
            "data:image/png;base64,{}",
            STANDARD.encode(b"fake-png")
        ));
        ArchiveEngine::save_memory(&root, memory).unwrap();
        let media_count = fs::read_dir(root.join("Media/photo")).unwrap().count();
        assert_eq!(media_count, 1);
        let loaded = ArchiveEngine::list_memories(&root).unwrap();
        assert!(
            loaded[0]["cover"]
                .as_str()
                .unwrap()
                .starts_with("data:image/png;base64,")
        );
    }

    #[test]
    fn rejects_unknown_or_mismatched_china_locations_before_commit() {
        let dir = tempdir().unwrap();
        let root = dir.path().join("archive");
        let state = dir.path().join("state");
        ArchiveEngine::create(&root, &state, "小林").unwrap();

        let unknown = ArchiveEngine::save_memory(&root, sample_memory("unknown", "123456"));
        assert!(unknown.unwrap_err().to_string().contains("省份无效"));

        let mismatch = ArchiveEngine::save_memory(&root, sample_memory("mismatch", "四川省"));
        assert!(mismatch.unwrap_err().to_string().contains("不匹配"));

        assert!(ArchiveEngine::list_memories(&root).unwrap().is_empty());
        assert!(read_visited(&root).unwrap().visits.is_empty());
        assert!(province_code("四川123").is_none());
    }
}
