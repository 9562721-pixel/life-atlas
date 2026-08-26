import { invoke } from "@tauri-apps/api/core";
import { open } from "@tauri-apps/plugin-dialog";
import type { Memory, MemoryDraft } from "./types";

export type NativeProvinceRef = {
  geoId: string;
  displayName: string;
};

export type NativeCommitReceipt = {
  schemaVersion: number;
  commitId: string;
  archiveId: string;
  occurredAt: string;
  timeZone: string;
  action: string;
  memoryId?: string;
  revision?: number;
  province?: NativeProvinceRef;
  contentSha256: string;
  status: "verified";
};

export type NativeArchiveStatus = {
  mode: "native";
  persistent: boolean;
  connected: boolean;
  needsSetup: boolean;
  needsReconnect: boolean;
  archiveId: string;
  ownerName: string;
  archivePath: string;
  defaultArchivePath: string;
  folderName: string;
  folderBound: boolean;
  folderSupported: boolean;
  personalCount: number;
  onboardingComplete: boolean;
  visitedProvinceNames: string[];
  lastCommitAt?: string;
  health: string;
  message: string;
};

export type NativeImportResult = {
  importedCount: number;
  skippedExamples: number;
  rejectedCount: number;
  importId: string;
};

declare global {
  interface Window {
    __TAURI_INTERNALS__?: unknown;
  }
}

export function nativeArchiveAvailable() {
  return typeof window !== "undefined" && Boolean(window.__TAURI_INTERNALS__);
}

export const nativeArchive = {
  bootstrap() {
    return invoke<NativeArchiveStatus>("archive_bootstrap");
  },
  create(displayName: string, archivePath?: string) {
    return invoke<NativeArchiveStatus>("archive_create", {
      displayName,
      archivePath: archivePath || null,
    });
  },
  open(archivePath: string) {
    return invoke<NativeArchiveStatus>("archive_open", { archivePath });
  },
  list() {
    return invoke<Memory[]>("archive_list_memories");
  },
  save(memory: MemoryDraft | Memory) {
    return invoke<Memory>("archive_save_memory", { memory });
  },
  remove(memoryId: string) {
    return invoke<void>("archive_remove_memory", { memoryId });
  },
  renameOwner(displayName: string) {
    return invoke<NativeArchiveStatus>("archive_rename_owner", { displayName });
  },
  setVisitedProvinces(provinceNames: string[]) {
    return invoke<NativeArchiveStatus>("archive_set_visited_provinces", { provinceNames });
  },
  receipts() {
    return invoke<NativeCommitReceipt[]>("archive_list_receipts");
  },
  importV15(payload: unknown) {
    return invoke<NativeImportResult>("archive_import_v15", { payload });
  },
  restoreLatest() {
    return invoke<NativeArchiveStatus>("archive_restore_latest");
  },
  async chooseDirectory(defaultPath?: string) {
    const selected = await open({
      directory: true,
      multiple: false,
      defaultPath,
      title: "选择人生档案文件夹",
    });
    return typeof selected === "string" ? selected : null;
  },
};
