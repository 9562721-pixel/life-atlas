import { openDB, type IDBPDatabase } from "idb";
import type { Memory, MemoryDraft } from "./types";

const DB_NAME = "travelarchive-v01";
const DB_VERSION = 1;
const MEMORY_STORE = "memories";
const META_STORE = "meta";
const TOMB_KEY = "travelarchive.removed";
const SEED_VERSION = 3;

/**
 * Preview adapter. The long-term home for memories is a local folder
 * (Markdown + JSON + photos). IndexedDB is only how this web preview
 * reads and writes while the product is still being shaped.
 */
const DEMO_MEMORIES: Memory[] = [
  {
    id: "memory-dali-2019",
    city: "大理",
    province: "云南省",
    country: "中国",
    lat: 25.6065,
    lng: 100.2676,
    date: "2019-07",
    dateLabel: "2019年夏",
    title: "风从洱海那边吹来",
    chapter: "第一次独自停留很久",
    story:
      "天刚亮，我沿着还没有醒来的街道慢慢走。那时并不知道应该去哪里，只觉得风从洱海那边吹来，整个人忽然安静下来。",
    reflection: "有些出发不是为了抵达，而是为了听见自己。",
    tags: ["独自旅行", "夏天"],
    people: [],
    emotion: ["平静"],
    cover: "/assets/rinko-dali.jpg",
    isExample: true,
    createdAt: "2019-07-18T08:00:00.000Z",
    updatedAt: "2019-07-18T08:00:00.000Z",
  },
  {
    id: "memory-beijing-2021",
    city: "北京",
    province: "北京市",
    country: "中国",
    lat: 39.9042,
    lng: 116.4074,
    date: "2021-10",
    dateLabel: "2021年秋",
    title: "秋天把城市吹得很远",
    chapter: "一次迟到很久的重逢",
    story: "傍晚从胡同里出来时，树叶正落在肩上。我们聊起各自错过的几年，却谁也没有急着解释。",
    reflection: "后来才明白，重逢不是回到从前，而是重新认识彼此。",
    tags: ["重逢", "秋天"],
    people: ["老朋友"],
    emotion: ["释然"],
    cover: "/assets/rinko-beijing.jpg",
    isExample: true,
    createdAt: "2021-10-09T10:00:00.000Z",
    updatedAt: "2021-10-09T10:00:00.000Z",
  },
  {
    id: "memory-guangzhou-2025",
    city: "广州",
    province: "广东省",
    country: "中国",
    lat: 23.1291,
    lng: 113.2644,
    date: "2025-04",
    dateLabel: "2025年春",
    title: "第一次独自旅行",
    chapter: "骑楼下的一场春雨",
    story:
      "一个人坐上绿皮火车，心里有点忐忑，又有点期待。下着小雨，空气里都是湿的。我在骑楼下慢慢走，没有目的地，只想看看这座城市在春天的样子。",
    reflection: "原来独自出发，不是为了逃离，而是为了与世界重新建立联系。",
    tags: ["独自旅行", "春天", "雨"],
    people: [],
    emotion: ["期待", "自由"],
    cover: "/assets/rinko-guangzhou.jpg",
    isExample: true,
    createdAt: "2025-04-12T09:00:00.000Z",
    updatedAt: "2025-04-12T09:00:00.000Z",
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
    title: input.title.trim(),
    chapter: input.chapter?.trim() || "",
    story: input.story?.trim() || "",
    reflection: input.reflection?.trim() || "",
    tags: asList(input.tags),
    people: asList(input.people),
    emotion: asList(input.emotion),
    cover: input.cover || "",
    coverOriginal: input.coverOriginal || "",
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
      .sort((a, b) => (a.date || "").localeCompare(b.date || ""));
  },
  async save(memory: MemoryDraft): Promise<Memory> {
    const database = await getDatabase();
    const normalized = normalizeMemory(memory);
    await database.put(MEMORY_STORE, normalized);
    return normalized;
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
