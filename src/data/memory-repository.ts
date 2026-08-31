import { openDB, type IDBPDatabase } from "idb";
import {
  buildArchive,
  downloadArchiveFile,
  emptyArchiveProfile,
  mergeMemories,
  parseArchive,
  personalMemories,
  readArchiveSnapshot,
  writeArchiveSnapshot,
  type ArchiveDocument,
  type ArchiveProfile,
} from "./archive-document";
import {
  boundFolderName,
  folderBindingSupported,
  pickArchiveFolder,
  readFolderArchive,
  restoreArchiveFolder,
  writeFolderArchive,
  type ArchiveDirectoryHandle,
} from "./archive-folder";
import {
  hasCompletedOnboarding,
  LAST_GATE_STORAGE_KEY,
  markOnboardingComplete,
  ONBOARDING_STORAGE_KEY,
  readLastGate,
  readVisitedProvinceNames,
  VISITED_PROVINCES_STORAGE_KEY,
  writeLastGate,
  writeVisitedProvinceNames,
} from "@/domain/onboarding";
import { readVisualSkin, VISUAL_SKIN_STORAGE_KEY } from "@/components/visual-skin";
import type { Memory, MemoryDraft, Retrospection } from "./types";
import { resolveAdministrativeLocation } from "./china-administrative-divisions";
import {
  nativeArchive,
  nativeArchiveAvailable,
  type NativeArchiveStatus,
  type NativeCommitReceipt,
} from "./native-archive";

const DB_NAME = "travelarchive-v01";
const DB_VERSION = 1;
const MEMORY_STORE = "memories";
const META_STORE = "meta";
const TOMB_KEY = "travelarchive.removed";
const EXAMPLES_HIDDEN_KEY = "travelarchive.examples.hidden";
const SEED_VERSION = 4;

/**
 * Preview adapter. The long-term home for memories is a local archive
 * (JSON, and optionally a folder). IndexedDB is the fast cache; localStorage
 * is the fallback that still works after the app is packaged onto a device.
 */
const DEMO_MEMORIES: Memory[] = [
  {
    id: "memory-harbin-2019",
    city: "哈尔滨",
    province: "黑龙江省",
    country: "中国",
    lat: 45.8038,
    lng: 126.5349,
    date: "2019-01",
    dateLabel: "2019年冬",
    title: "那天我第一次意识到，远方是真的。",
    oneLine: "那天我第一次意识到，远方是真的。",
    chapter: "离家以后见到的第一场大雪",
    story: "雪下得很大。我拖着箱子站在路边，不知道下一班车什么时候来。那一刻很冷，也很自由。",
    reflection: "",
    subjectiveEvaluation: "喜欢，但不想久住。",
    evaluationReason: "冬天太冷。",
    selfState: "第一次离家很远",
    tags: ["离家", "冬天"],
    people: [],
    emotion: ["自由", "不安"],
    cover: "/assets/atmosphere-heilongjiang.jpg",
    retrospections: [
      {
        id: "retrospection-harbin-2026",
        writtenAt: "2026-08-24T08:00:00.000Z",
        text: "现在再看，那时的我不是勇敢，只是还不知道害怕会是什么样。",
      },
    ],
    isExample: true,
    createdAt: "2019-01-18T08:00:00.000Z",
    updatedAt: "2026-08-24T08:00:00.000Z",
  },
  {
    id: "memory-guangzhou-2025",
    city: "广州",
    province: "广东省",
    country: "中国",
    lat: 23.1291,
    lng: 113.2644,
    date: "2026-04",
    dateLabel: "2026年春",
    title: "那个晚上，我坐在海边，很久没有说话。",
    oneLine: "那个晚上，我坐在海边，很久没有说话。",
    chapter: "从哈尔滨走到广东以后",
    story: "那个晚上，我坐在海边，很久没有说话。没有发生特别的事，但我一直记得风和海水的声音。",
    reflection: "",
    subjectiveEvaluation: "想再回来。",
    evaluationReason: "这里让我安静下来。",
    selfState: "刚刚结束一段很累的生活",
    tags: ["海边", "停下来"],
    people: [],
    emotion: ["平静", "疲惫"],
    cover: "/assets/rinko-guangzhou.jpg",
    retrospections: [],
    isExample: true,
    createdAt: "2026-04-12T09:00:00.000Z",
    updatedAt: "2026-04-12T09:00:00.000Z",
  },
];

type ArchiveDB = {
  memories: {
    key: string;
    value: Memory;
  };
  meta: {
    key: string;
    value: unknown;
  };
};

export type StorageMode = "native" | "idb" | "local" | "memory";

export type ArchiveStatus = {
  mode: StorageMode;
  persistent: boolean;
  connected?: boolean;
  needsSetup?: boolean;
  needsReconnect?: boolean;
  archiveId?: string;
  ownerName?: string;
  archivePath?: string;
  defaultArchivePath?: string;
  folderBound: boolean;
  folderSupported: boolean;
  folderName: string;
  personalCount: number;
  onboardingComplete?: boolean;
  visitedProvinceNames?: string[];
  lastCommitAt?: string;
  health?: string;
  message?: string;
};

type RuntimeState = {
  memories: Map<string, Memory>;
  tombs: Set<string>;
  seedVersion: number;
  mode: StorageMode;
};

export const SEED_MEMORIES: Memory[] = DEMO_MEMORIES;

let databasePromise: Promise<IDBPDatabase<ArchiveDB> | null> | undefined;
let runtime: RuntimeState | null = null;
let folderHandle: ArchiveDirectoryHandle | null = null;
let persistQueued: Promise<StorageMode> | null = null;
let nativeStatus: NativeArchiveStatus | null = null;

async function getNativeStatus(refresh = false) {
  if (!nativeArchiveAvailable()) return null;
  if (!nativeStatus || refresh) nativeStatus = await nativeArchive.bootstrap();
  return nativeStatus;
}

function tombstones(): string[] {
  try {
    const raw = localStorage.getItem(TOMB_KEY);
    const parsed = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? parsed.map(String) : [];
  } catch {
    return [];
  }
}

function rememberTomb(id: string) {
  const next = [...new Set([...tombstones(), id])];
  try {
    localStorage.setItem(TOMB_KEY, JSON.stringify(next));
  } catch {
    /* ignore quota */
  }
  return next;
}

function examplesHiddenFlag() {
  try {
    return localStorage.getItem(EXAMPLES_HIDDEN_KEY) === "true";
  } catch {
    return false;
  }
}

function currentProfile(tombs: Iterable<string>): ArchiveProfile {
  return emptyArchiveProfile({
    onboardingComplete: hasCompletedOnboarding(),
    visitedProvinceNames: readVisitedProvinceNames(),
    visualSkin: readVisualSkin(),
    examplesHidden: examplesHiddenFlag(),
    lastGate: readLastGate() || "map",
    removedIds: [...tombs],
  });
}

function applyProfile(profile: ArchiveProfile) {
  if (profile.onboardingComplete) markOnboardingComplete();
  writeVisitedProvinceNames(profile.visitedProvinceNames);
  writeLastGate(profile.lastGate);
  try {
    localStorage.setItem(VISUAL_SKIN_STORAGE_KEY, profile.visualSkin);
    localStorage.setItem(EXAMPLES_HIDDEN_KEY, String(profile.examplesHidden));
    localStorage.setItem(TOMB_KEY, JSON.stringify(profile.removedIds));
  } catch {
    /* ignore unavailable storage */
  }
}

function asList(value: unknown): string[] {
  return Array.isArray(value) ? value.map(String).filter(Boolean) : [];
}

function asRetrospections(value: unknown): Retrospection[] {
  if (!Array.isArray(value)) return [];
  return value
    .map((item) => {
      if (!item || typeof item !== "object") return null;
      const entry = item as Partial<Retrospection>;
      const text = String(entry.text || "").trim();
      if (!text) return null;
      return {
        id: String(entry.id || `retrospection-${Date.now().toString(36)}`),
        writtenAt: String(entry.writtenAt || new Date().toISOString()),
        text,
      };
    })
    .filter((item): item is Retrospection => Boolean(item));
}

function normalizeMemory(input: MemoryDraft): Memory {
  const now = new Date().toISOString();
  const location = resolveAdministrativeLocation(input);
  return {
    id: input.id || `memory-${Date.now().toString(36)}-${Math.random().toString(16).slice(2, 10)}`,
    city: location?.city || input.city.trim(),
    cityCode: location?.cityCode || input.cityCode,
    province: location?.province || (input.province ?? "").trim(),
    provinceCode: location?.provinceCode || input.provinceCode,
    country: input.country?.trim() || "中国",
    lat: Number(input.lat) || 35,
    lng: Number(input.lng) || 104,
    date: input.date || "",
    dateLabel: input.dateLabel?.trim() || input.date || "时间未详",
    title: input.oneLine?.trim() || input.title.trim(),
    oneLine: input.oneLine?.trim() || input.title.trim(),
    chapter: input.chapter?.trim() || "",
    story: input.story?.trim() || "",
    reflection: input.reflection?.trim() || "",
    subjectiveEvaluation: input.subjectiveEvaluation?.trim() || "",
    evaluationReason: input.evaluationReason?.trim() || "",
    selfState: input.selfState?.trim() || "",
    tags: asList(input.tags),
    people: asList(input.people),
    emotion: asList(input.emotion),
    cover: input.cover || "",
    coverOriginal: input.coverOriginal || "",
    retrospections: asRetrospections(input.retrospections),
    isExample: false,
    createdAt: input.createdAt || now,
    updatedAt: now,
  };
}

function listed(memory: Memory): Memory {
  return {
    ...normalizeMemory({
      ...memory,
      oneLine: memory.oneLine || memory.title,
      title: memory.title || memory.oneLine || `${memory.city}的瞬间`,
    }),
    isExample: Boolean(memory.isExample),
    createdAt: memory.createdAt,
    updatedAt: memory.updatedAt,
  };
}

function getDatabase() {
  if (!databasePromise) {
    if (typeof indexedDB === "undefined") {
      databasePromise = Promise.resolve(null);
      return databasePromise;
    }
    databasePromise = openDB<ArchiveDB>(DB_NAME, DB_VERSION, {
      upgrade(database) {
        if (!database.objectStoreNames.contains(MEMORY_STORE)) {
          database.createObjectStore(MEMORY_STORE, { keyPath: "id" });
        }
        if (!database.objectStoreNames.contains(META_STORE)) {
          database.createObjectStore(META_STORE);
        }
      },
    }).catch(() => null);
  }
  return databasePromise;
}

async function loadIdbBundle(): Promise<{ memories: Memory[]; tombs: string[]; seedVersion: number } | null> {
  try {
    const database = await getDatabase();
    if (!database) return null;
    const storedTombs = (await database.get(META_STORE, "removed-ids")) as string[] | undefined;
    const seedVersion = Number(await database.get(META_STORE, "seed-version")) || 0;
    const rows = await database.getAll(MEMORY_STORE);
    return {
      memories: rows,
      tombs: [...new Set([...(storedTombs || []), ...tombstones()])],
      seedVersion,
    };
  } catch {
    databasePromise = Promise.resolve(null);
    return null;
  }
}

async function writeIdb(state: RuntimeState) {
  const database = await getDatabase();
  if (!database) return false;
  const transaction = database.transaction([MEMORY_STORE, META_STORE], "readwrite");
  const store = transaction.objectStore(MEMORY_STORE);
  const existing = await store.getAll();
  const keep = new Set(state.memories.keys());
  for (const row of existing) {
    if (!keep.has(row.id) || state.tombs.has(row.id)) await store.delete(row.id);
  }
  for (const memory of state.memories.values()) {
    if (state.tombs.has(memory.id)) continue;
    await store.put(memory);
  }
  await transaction.objectStore(META_STORE).put(true, "seeded");
  await transaction.objectStore(META_STORE).put(state.seedVersion, "seed-version");
  await transaction.objectStore(META_STORE).put([...state.tombs], "removed-ids");
  await transaction.done;
  return true;
}

function applySeeds(memories: Memory[], tombs: Set<string>, seedVersion: number) {
  if (seedVersion === SEED_VERSION) {
    return { memories, seedVersion };
  }
  const currentSeeds = new Set(DEMO_MEMORIES.map((memory) => memory.id));
  const kept = memories.filter((memory) => !(memory.isExample && !currentSeeds.has(memory.id)));
  const byId = new Map(kept.map((memory) => [memory.id, memory]));
  for (const memory of DEMO_MEMORIES) {
    if (tombs.has(memory.id)) continue;
    const existing = byId.get(memory.id);
    if (!existing || existing.isExample) byId.set(memory.id, memory);
  }
  return { memories: [...byId.values()], seedVersion: SEED_VERSION };
}

function requestPersistentStorage() {
  try {
    void navigator.storage?.persist?.();
  } catch {
    /* private mode / unsupported */
  }
}

async function persistState(state: RuntimeState): Promise<StorageMode> {
  const doc = buildArchive(currentProfile(state.tombs), [...state.memories.values()]);
  const localOk = writeArchiveSnapshot(doc);
  let idbOk = false;
  try {
    idbOk = await writeIdb(state);
  } catch {
    idbOk = false;
  }
  if (folderHandle) {
    try {
      await writeFolderArchive(folderHandle, {
        ...doc,
        memories: personalMemories(doc.memories),
      });
    } catch {
      /* folder permission may have been revoked */
    }
  }
  if (idbOk) return "idb";
  if (localOk) return "local";
  return "memory";
}

function queuePersist(state: RuntimeState) {
  persistQueued = (persistQueued ?? Promise.resolve<StorageMode>("local")).then(() => persistState(state)).then((mode) => {
    state.mode = mode;
    return mode;
  });
  return persistQueued;
}

async function hydrate(): Promise<RuntimeState> {
  if (runtime) return runtime;
  requestPersistentStorage();
  const fromIdb = await loadIdbBundle();
  const fromLocal = readArchiveSnapshot();
  if (!folderHandle) {
    folderHandle = await restoreArchiveFolder(false);
  }
  const fromFolder = folderHandle ? await readFolderArchive(folderHandle) : null;

  const tombs = new Set<string>([
    ...(fromIdb?.tombs || []),
    ...(fromLocal?.profile.removedIds || []),
    ...(fromFolder?.profile.removedIds || []),
    ...tombstones(),
  ]);

  let merged = mergeMemories(fromIdb?.memories || [], fromLocal?.memories || []);
  if (fromFolder?.memories.length) merged = mergeMemories(merged, fromFolder.memories);

  const seeded = applySeeds(merged, tombs, fromIdb?.seedVersion || 0);
  const memories = new Map(
    seeded.memories
      .filter((memory) => !tombs.has(memory.id))
      .map((memory) => [memory.id, listed(memory)]),
  );

  if (fromFolder?.profile) applyProfile(fromFolder.profile);
  else if (fromLocal?.profile && (fromLocal.profile.onboardingComplete || personalMemories(fromLocal.memories).length)) {
    applyProfile({
      ...fromLocal.profile,
      visitedProvinceNames: fromLocal.profile.visitedProvinceNames.length
        ? fromLocal.profile.visitedProvinceNames
        : readVisitedProvinceNames(),
      visualSkin: fromLocal.profile.visualSkin || readVisualSkin(),
    });
  }

  runtime = {
    memories,
    tombs,
    seedVersion: seeded.seedVersion,
    mode: fromIdb ? "idb" : fromLocal ? "local" : "memory",
  };
  runtime.mode = await persistState(runtime);
  return runtime;
}

function listedState(state: RuntimeState): Memory[] {
  return [...state.memories.values()]
    .filter((memory) => !state.tombs.has(memory.id))
    .sort((a, b) => (a.date || "").localeCompare(b.date || ""));
}

export const memoryRepository = {
  async list(): Promise<Memory[]> {
    const native = await getNativeStatus();
    if (native) {
      if (!native.connected) return DEMO_MEMORIES;
      return (await nativeArchive.list()).map(listed);
    }
    const state = await hydrate();
    return listedState(state);
  },
  async save(memory: MemoryDraft): Promise<Memory> {
    if (!resolveAdministrativeLocation(memory)) {
      throw new Error("请从列表中依次选择省和市，确认地点后才能保存");
    }
    const native = await getNativeStatus();
    if (native) {
      if (!native.connected) throw new Error("请先建立你的本地人生档案");
      const saved = await nativeArchive.save(listed({ ...normalizeMemory(memory), isExample: false }));
      nativeStatus = await nativeArchive.bootstrap();
      return listed(saved);
    }
    const state = await hydrate();
    const normalized = listed({ ...normalizeMemory(memory), isExample: false });
    state.tombs.delete(normalized.id);
    state.memories.set(normalized.id, normalized);
    state.mode = await queuePersist(state);
    return normalized;
  },
  async appendRetrospection(id: string, text: string): Promise<Memory> {
    const native = await getNativeStatus();
    if (native) {
      const existing = (await nativeArchive.list()).find((memory) => memory.id === id);
      if (!existing) throw new Error("没有找到这一瞬间");
      const now = new Date().toISOString();
      const saved = await nativeArchive.save({
        ...listed(existing),
        isExample: false,
        createdAt: existing.createdAt,
        updatedAt: now,
        retrospections: [
          ...existing.retrospections,
          {
            id: `retrospection-${Date.now().toString(36)}-${Math.random().toString(16).slice(2, 8)}`,
            writtenAt: now,
            text: text.trim(),
          },
        ],
      });
      nativeStatus = await nativeArchive.bootstrap();
      return listed(saved);
    }
    const state = await hydrate();
    const existing = state.memories.get(id);
    if (!existing) throw new Error("没有找到这一瞬间");
    const now = new Date().toISOString();
    const next: Memory = {
      ...listed(existing),
      isExample: false,
      createdAt: existing.createdAt,
      updatedAt: now,
      retrospections: [
        ...existing.retrospections,
        {
          id: `retrospection-${Date.now().toString(36)}-${Math.random().toString(16).slice(2, 8)}`,
          writtenAt: now,
          text: text.trim(),
        },
      ],
    };
    state.memories.set(id, next);
    state.mode = await queuePersist(state);
    return next;
  },
  async remove(id: string): Promise<void> {
    const native = await getNativeStatus();
    if (native) {
      await nativeArchive.remove(id);
      nativeStatus = await nativeArchive.bootstrap();
      return;
    }
    const state = await hydrate();
    state.memories.delete(id);
    state.tombs = new Set(rememberTomb(id));
    state.mode = await queuePersist(state);
  },
  async flush(): Promise<void> {
    if (nativeArchiveAvailable()) return;
    if (!runtime) return;
    runtime.mode = await persistState(runtime);
  },
  async exportArchive(): Promise<ArchiveDocument> {
    const native = await getNativeStatus();
    if (native?.connected) {
      const doc = buildArchive(currentProfile([]), personalMemories((await nativeArchive.list()).map(listed)));
      downloadArchiveFile(doc);
      return doc;
    }
    const state = await hydrate();
    const doc = buildArchive(currentProfile(state.tombs), personalMemories(listedState(state)));
    downloadArchiveFile(doc);
    return doc;
  },
  async importArchive(raw: unknown): Promise<{ count: number; profile: ArchiveProfile }> {
    const parsed = typeof raw === "string" ? parseArchive(JSON.parse(raw)) : parseArchive(raw);
    if (!parsed) throw new Error("这不是一份旅行档案");
    const native = await getNativeStatus();
    if (native) {
      if (!native.connected) throw new Error("请先建立你的本地人生档案");
      const result = await nativeArchive.importV15(parsed);
      nativeStatus = await nativeArchive.bootstrap();
      return {
        count: result.importedCount,
        profile: parsed.profile,
      };
    }
    const state = await hydrate();
    applyProfile(parsed.profile);
    for (const id of parsed.profile.removedIds) {
      state.tombs.add(id);
      rememberTomb(id);
      state.memories.delete(id);
    }
    const incoming = parsed.memories.map((memory) => listed({ ...memory, isExample: false }));
    const merged = mergeMemories(listedState(state), incoming);
    state.memories = new Map(merged.filter((memory) => !state.tombs.has(memory.id)).map((memory) => [memory.id, memory]));
    state.mode = await persistState(state);
    return { count: personalMemories(listedState(state)).length, profile: currentProfile(state.tombs) };
  },
  async bindLocalFolder(): Promise<string> {
    const native = await getNativeStatus();
    if (native) {
      const selected = await nativeArchive.chooseDirectory(native.archivePath || native.defaultArchivePath);
      if (!selected) return native.folderName;
      nativeStatus = await nativeArchive.open(selected);
      return nativeStatus.folderName;
    }
    const handle = await pickArchiveFolder();
    folderHandle = handle;
    const existing = await readFolderArchive(handle);
    if (existing?.memories.length || existing?.profile.onboardingComplete) {
      await memoryRepository.importArchive(existing);
    } else {
      const state = await hydrate();
      await persistState(state);
    }
    return handle.name;
  },
  async reconnectLocalFolder(): Promise<string | null> {
    const native = await getNativeStatus();
    if (native) {
      const selected = await nativeArchive.chooseDirectory(native.archivePath || native.defaultArchivePath);
      if (!selected) return null;
      nativeStatus = await nativeArchive.open(selected);
      return nativeStatus.folderName;
    }
    const handle = await restoreArchiveFolder(true);
    if (!handle) return null;
    folderHandle = handle;
    const existing = await readFolderArchive(handle);
    if (existing) await memoryRepository.importArchive(existing);
    else await persistState(await hydrate());
    return handle.name;
  },
  async status(): Promise<ArchiveStatus> {
    const native = await getNativeStatus(true);
    if (native) return native;
    const state = await hydrate();
    let persistent = state.mode !== "memory";
    try {
      persistent = Boolean(await navigator.storage?.persisted?.()) || persistent;
    } catch {
      /* ignore */
    }
    return {
      mode: state.mode,
      persistent,
      folderBound: Boolean(folderHandle),
      folderSupported: folderBindingSupported(),
      folderName: boundFolderName() || folderHandle?.name || "",
      personalCount: personalMemories(listedState(state)).length,
    };
  },
  async createNativeArchive(displayName: string, archivePath?: string): Promise<ArchiveStatus> {
    if (!nativeArchiveAvailable()) throw new Error("当前不是本地应用环境");
    nativeStatus = await nativeArchive.create(displayName, archivePath);
    const legacy = readArchiveSnapshot();
    if (legacy && (legacy.profile.onboardingComplete || personalMemories(legacy.memories).length)) {
      await nativeArchive.importV15(legacy);
      nativeStatus = await nativeArchive.bootstrap();
    }
    return nativeStatus;
  },
  async chooseNativeArchiveDirectory(defaultPath?: string): Promise<string | null> {
    if (!nativeArchiveAvailable()) return null;
    return nativeArchive.chooseDirectory(defaultPath);
  },
  async openNativeArchive(archivePath: string): Promise<ArchiveStatus> {
    if (!nativeArchiveAvailable()) throw new Error("当前不是本地应用环境");
    nativeStatus = await nativeArchive.open(archivePath);
    return nativeStatus;
  },
  async renameOwner(displayName: string): Promise<ArchiveStatus> {
    if (!nativeArchiveAvailable()) throw new Error("当前不是本地应用环境");
    nativeStatus = await nativeArchive.renameOwner(displayName);
    return nativeStatus;
  },
  async setVisitedProvinceNames(provinceNames: Iterable<string>): Promise<string[]> {
    const names = [...provinceNames]
      .map((name) => String(name).trim())
      .filter(Boolean);
    const native = await getNativeStatus();
    if (native) {
      if (!native.connected) throw new Error("请先建立你的本地人生档案");
      nativeStatus = await nativeArchive.setVisitedProvinces(names);
      return nativeStatus.visitedProvinceNames;
    }
    const persisted = writeVisitedProvinceNames(names);
    if (runtime) runtime.mode = await persistState(runtime);
    return persisted;
  },
  async receipts(): Promise<NativeCommitReceipt[]> {
    if (!nativeArchiveAvailable()) return [];
    const native = await getNativeStatus();
    if (!native?.connected) return [];
    return nativeArchive.receipts();
  },
  async restoreLatestRecovery(): Promise<ArchiveStatus> {
    if (!nativeArchiveAvailable()) throw new Error("当前不是本地应用环境");
    nativeStatus = await nativeArchive.restoreLatest();
    return nativeStatus;
  },
};

export const ARCHIVE_STORAGE_KEYS = {
  snapshot: "life-atlas.archive-snapshot.v1",
  onboarding: ONBOARDING_STORAGE_KEY,
  visited: VISITED_PROVINCES_STORAGE_KEY,
  lastGate: LAST_GATE_STORAGE_KEY,
  skin: VISUAL_SKIN_STORAGE_KEY,
  examplesHidden: EXAMPLES_HIDDEN_KEY,
};
