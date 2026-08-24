import { openDB, type IDBPDatabase } from "idb";
import type { Memory, MemoryDraft, Retrospection } from "./types";

const DB_NAME = "travelarchive-v01";
const DB_VERSION = 1;
const MEMORY_STORE = "memories";
const META_STORE = "meta";
const TOMB_KEY = "travelarchive.removed";
const SEED_VERSION = 4;

/**
 * Preview adapter. The long-term home for memories is a local folder
 * (Markdown + JSON + photos). IndexedDB is only how this web preview
 * reads and writes while the product is still being shaped.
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
    value: boolean | number | string[];
  };
};

export const SEED_MEMORIES: Memory[] = DEMO_MEMORIES;

let databasePromise: Promise<IDBPDatabase<ArchiveDB>> | undefined;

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

async function loadTombs(database: IDBPDatabase<ArchiveDB>) {
  const stored = (await database.get(META_STORE, "removed-ids")) as string[] | undefined;
  return [...new Set([...(stored || []), ...tombstones()])];
}

function getDatabase() {
  if (!databasePromise) {
    databasePromise = openDB<ArchiveDB>(DB_NAME, DB_VERSION, {
      upgrade(database) {
        if (!database.objectStoreNames.contains(MEMORY_STORE)) {
          database.createObjectStore(MEMORY_STORE, { keyPath: "id" });
        }
        if (!database.objectStoreNames.contains(META_STORE)) {
          database.createObjectStore(META_STORE);
        }
      },
    });
  }
  return databasePromise;
}

async function ensureDemoData() {
  const database = await getDatabase();
  const gone = new Set(await loadTombs(database));
  const seedVersion = await database.get(META_STORE, "seed-version");
  if (seedVersion === SEED_VERSION) return;
  const transaction = database.transaction([MEMORY_STORE, META_STORE], "readwrite");
  const store = transaction.objectStore(MEMORY_STORE);
  const currentSeeds = new Set(DEMO_MEMORIES.map((memory) => memory.id));
  const existingRows = await store.getAll();
  for (const row of existingRows) {
    if (row.isExample && !currentSeeds.has(row.id)) {
      await store.delete(row.id);
    }
  }
  for (const memory of DEMO_MEMORIES) {
    if (gone.has(memory.id)) continue;
    const existing = await store.get(memory.id);
    if (!existing || existing.isExample) {
      await store.put(memory);
    }
  }
  await transaction.objectStore(META_STORE).put(true, "seeded");
  await transaction.objectStore(META_STORE).put(SEED_VERSION, "seed-version");
  await transaction.done;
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
  return {
    id: input.id || `memory-${Date.now().toString(36)}-${Math.random().toString(16).slice(2, 10)}`,
    city: input.city.trim(),
    province: (input.province ?? "").trim(),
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

export const memoryRepository = {
  async list(): Promise<Memory[]> {
    await ensureDemoData();
    const database = await getDatabase();
    const gone = new Set(await loadTombs(database));
    const rows = await database.getAll(MEMORY_STORE);
    for (const id of gone) {
      if (rows.some((row) => row.id === id)) {
        await database.delete(MEMORY_STORE, id);
      }
    }
    return rows
      .filter((row) => !gone.has(row.id))
      .map((row) => ({
        ...normalizeMemory({
          ...row,
          oneLine: row.oneLine || row.title,
          title: row.title || row.oneLine || `${row.city}的瞬间`,
        }),
        isExample: Boolean(row.isExample),
        createdAt: row.createdAt,
        updatedAt: row.updatedAt,
      }))
      .sort((a, b) => (a.date || "").localeCompare(b.date || ""));
  },
  async save(memory: MemoryDraft): Promise<Memory> {
    const database = await getDatabase();
    const normalized = normalizeMemory(memory);
    await database.put(MEMORY_STORE, normalized);
    return normalized;
  },
  async appendRetrospection(id: string, text: string): Promise<Memory> {
    const database = await getDatabase();
    const existing = await database.get(MEMORY_STORE, id);
    if (!existing) throw new Error("没有找到这一瞬间");
    const normalized = normalizeMemory({
      ...existing,
      oneLine: existing.oneLine || existing.title,
      title: existing.title || existing.oneLine || `${existing.city}的瞬间`,
    });
    const now = new Date().toISOString();
    const next: Memory = {
      ...normalized,
      isExample: false,
      createdAt: existing.createdAt,
      updatedAt: now,
      retrospections: [
        ...normalized.retrospections,
        {
          id: `retrospection-${Date.now().toString(36)}-${Math.random().toString(16).slice(2, 8)}`,
          writtenAt: now,
          text: text.trim(),
        },
      ],
    };
    await database.put(MEMORY_STORE, next);
    return next;
  },
  async remove(id: string): Promise<void> {
    const database = await getDatabase();
    const tombs = rememberTomb(id);
    const transaction = database.transaction([MEMORY_STORE, META_STORE], "readwrite");
    await transaction.objectStore(MEMORY_STORE).delete(id);
    await transaction.objectStore(META_STORE).put(tombs, "removed-ids");
    await transaction.done;
    const still = await database.get(MEMORY_STORE, id);
    if (still) {
      await database.delete(MEMORY_STORE, id);
    }
  },
};
