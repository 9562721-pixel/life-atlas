import { parseArchive, serializeArchive, type ArchiveDocument } from "./archive-document";

const ARCHIVE_FILE = "旅行档案.json";
const HANDLE_DB = "travelarchive-folder-v1";
const HANDLE_STORE = "handles";
const HANDLE_KEY = "directory";

type WritableFile = {
  write: (data: string) => Promise<void>;
  close: () => Promise<void>;
};

type FileHandle = {
  getFile: () => Promise<File>;
  createWritable: () => Promise<WritableFile>;
};

export type ArchiveDirectoryHandle = {
  name: string;
  queryPermission: (descriptor: { mode: "readwrite" }) => Promise<PermissionState>;
  requestPermission: (descriptor: { mode: "readwrite" }) => Promise<PermissionState>;
  getFileHandle: (name: string, options?: { create?: boolean }) => Promise<FileHandle>;
};

declare global {
  interface Window {
    showDirectoryPicker?: (options?: {
      mode?: "read" | "readwrite";
      startIn?: "documents" | "desktop" | "downloads";
    }) => Promise<ArchiveDirectoryHandle>;
  }
}

let sessionHandle: ArchiveDirectoryHandle | null = null;

export function folderBindingSupported() {
  return typeof window !== "undefined" && typeof window.showDirectoryPicker === "function";
}

export function boundFolderName() {
  return sessionHandle?.name || "";
}

function openHandleDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(HANDLE_DB, 1);
    request.onupgradeneeded = () => {
      const database = request.result;
      if (!database.objectStoreNames.contains(HANDLE_STORE)) {
        database.createObjectStore(HANDLE_STORE);
      }
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error || new Error("无法打开文件夹索引"));
  });
}

async function rememberHandle(handle: ArchiveDirectoryHandle) {
  sessionHandle = handle;
  try {
    const database = await openHandleDb();
    await new Promise<void>((resolve, reject) => {
      const transaction = database.transaction(HANDLE_STORE, "readwrite");
      transaction.objectStore(HANDLE_STORE).put(handle, HANDLE_KEY);
      transaction.oncomplete = () => resolve();
      transaction.onerror = () => reject(transaction.error);
    });
    database.close();
  } catch {
    /* IndexedDB may be missing; the folder still works for this session. */
  }
}

async function storedHandle(): Promise<ArchiveDirectoryHandle | null> {
  if (sessionHandle) return sessionHandle;
  try {
    const database = await openHandleDb();
    const handle = await new Promise<ArchiveDirectoryHandle | null>((resolve, reject) => {
      const transaction = database.transaction(HANDLE_STORE, "readonly");
      const request = transaction.objectStore(HANDLE_STORE).get(HANDLE_KEY);
      request.onsuccess = () => resolve((request.result as ArchiveDirectoryHandle | undefined) || null);
      request.onerror = () => reject(request.error);
    });
    database.close();
    sessionHandle = handle;
    return handle;
  } catch {
    return sessionHandle;
  }
}

async function ensurePermission(handle: ArchiveDirectoryHandle, interactive: boolean) {
  const query = await handle.queryPermission({ mode: "readwrite" });
  if (query === "granted") return true;
  if (!interactive) return false;
  const next = await handle.requestPermission({ mode: "readwrite" });
  return next === "granted";
}

export async function pickArchiveFolder(): Promise<ArchiveDirectoryHandle> {
  if (!folderBindingSupported() || !window.showDirectoryPicker) {
    throw new Error("这台设备还不支持直接写入文件夹");
  }
  const handle = await window.showDirectoryPicker({
    mode: "readwrite",
    startIn: "documents",
  });
  const allowed = await ensurePermission(handle, true);
  if (!allowed) throw new Error("没有写入这个文件夹的许可");
  await rememberHandle(handle);
  return handle;
}

export async function restoreArchiveFolder(interactive = false): Promise<ArchiveDirectoryHandle | null> {
  const handle = await storedHandle();
  if (!handle) return null;
  const allowed = await ensurePermission(handle, interactive);
  if (!allowed) return null;
  sessionHandle = handle;
  return handle;
}

export async function readFolderArchive(handle: ArchiveDirectoryHandle): Promise<ArchiveDocument | null> {
  try {
    const fileHandle = await handle.getFileHandle(ARCHIVE_FILE);
    const file = await fileHandle.getFile();
    const text = await file.text();
    if (!text.trim()) return null;
    return parseArchive(JSON.parse(text));
  } catch {
    return null;
  }
}

export async function writeFolderArchive(handle: ArchiveDirectoryHandle, doc: ArchiveDocument) {
  const fileHandle = await handle.getFileHandle(ARCHIVE_FILE, { create: true });
  const writable = await fileHandle.createWritable();
  await writable.write(serializeArchive(doc));
  await writable.close();
}
