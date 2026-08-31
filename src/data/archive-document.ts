import type { Memory, Retrospection } from "./types";

export const ARCHIVE_KIND = "travel-archive";
export const ARCHIVE_VERSION = 1;
export const ARCHIVE_SNAPSHOT_KEY = "life-atlas.archive-snapshot.v1";

export type ArchiveProfile = {
  onboardingComplete: boolean;
  visitedProvinceNames: string[];
  visualSkin: "archive" | "realist";
  examplesHidden: boolean;
  lastGate: "map" | "open";
  removedIds: string[];
};

export type ArchiveDocument = {
  version: number;
  kind: typeof ARCHIVE_KIND;
  exportedAt: string;
  profile: ArchiveProfile;
  memories: Memory[];
};

const EMPTY_PROFILE: ArchiveProfile = {
  onboardingComplete: false,
  visitedProvinceNames: [],
  visualSkin: "realist",
  examplesHidden: false,
  lastGate: "map",
  removedIds: [],
};

function asList(value: unknown): string[] {
  return Array.isArray(value) ? [...new Set(value.map(String).map((item) => item.trim()).filter(Boolean))] : [];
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

export function emptyArchiveProfile(overrides: Partial<ArchiveProfile> = {}): ArchiveProfile {
  return {
    ...EMPTY_PROFILE,
    ...overrides,
    visitedProvinceNames: asList(overrides.visitedProvinceNames ?? EMPTY_PROFILE.visitedProvinceNames),
    removedIds: asList(overrides.removedIds ?? EMPTY_PROFILE.removedIds),
    visualSkin: overrides.visualSkin === "archive" ? "archive" : "realist",
    lastGate: overrides.lastGate === "open" ? "open" : "map",
  };
}

export function coerceMemory(input: unknown): Memory | null {
  if (!input || typeof input !== "object") return null;
  const row = input as Partial<Memory>;
  const city = String(row.city || "").trim();
  const title = String(row.oneLine || row.title || "").trim() || (city ? `${city}的瞬间` : "");
  if (!city && !title) return null;
  const now = new Date().toISOString();
  return {
    id: String(row.id || `memory-${Date.now().toString(36)}-${Math.random().toString(16).slice(2, 10)}`),
    city,
    cityCode: row.cityCode ? String(row.cityCode) : undefined,
    province: String(row.province || "").trim(),
    provinceCode: row.provinceCode ? String(row.provinceCode) : undefined,
    country: String(row.country || "中国").trim() || "中国",
    lat: Number(row.lat) || 35,
    lng: Number(row.lng) || 104,
    date: String(row.date || ""),
    dateLabel: String(row.dateLabel || row.date || "时间未详").trim() || "时间未详",
    title,
    oneLine: String(row.oneLine || title).trim() || title,
    chapter: String(row.chapter || "").trim(),
    story: String(row.story || "").trim(),
    reflection: String(row.reflection || "").trim(),
    subjectiveEvaluation: String(row.subjectiveEvaluation || "").trim(),
    evaluationReason: String(row.evaluationReason || "").trim(),
    selfState: String(row.selfState || "").trim(),
    tags: asList(row.tags),
    people: asList(row.people),
    emotion: asList(row.emotion),
    cover: String(row.cover || ""),
    coverOriginal: String(row.coverOriginal || ""),
    retrospections: asRetrospections(row.retrospections),
    isExample: Boolean(row.isExample),
    createdAt: String(row.createdAt || now),
    updatedAt: String(row.updatedAt || now),
  };
}

export function parseArchive(raw: unknown): ArchiveDocument | null {
  if (!raw || typeof raw !== "object") return null;
  const input = raw as Partial<ArchiveDocument> & { memories?: unknown; profile?: Partial<ArchiveProfile> };
  if (input.kind && input.kind !== ARCHIVE_KIND) return null;
  const memories = Array.isArray(input.memories)
    ? input.memories.map(coerceMemory).filter((item): item is Memory => Boolean(item))
    : [];
  const profileInput: Partial<ArchiveProfile> =
    input.profile && typeof input.profile === "object" ? input.profile : {};
  return {
    version: Number(input.version) || ARCHIVE_VERSION,
    kind: ARCHIVE_KIND,
    exportedAt: String(input.exportedAt || new Date().toISOString()),
    profile: emptyArchiveProfile({
      onboardingComplete: Boolean(profileInput.onboardingComplete),
      visitedProvinceNames: asList(profileInput.visitedProvinceNames),
      visualSkin: profileInput.visualSkin === "archive" ? "archive" : "realist",
      examplesHidden: Boolean(profileInput.examplesHidden),
      lastGate: profileInput.lastGate === "open" ? "open" : "map",
      removedIds: asList(profileInput.removedIds),
    }),
    memories,
  };
}

export function buildArchive(profile: ArchiveProfile, memories: Memory[], exportedAt = new Date().toISOString()): ArchiveDocument {
  return {
    version: ARCHIVE_VERSION,
    kind: ARCHIVE_KIND,
    exportedAt,
    profile: emptyArchiveProfile(profile),
    memories: memories.map((memory) => coerceMemory(memory)).filter((item): item is Memory => Boolean(item)),
  };
}

export function personalMemories(memories: Memory[]): Memory[] {
  return memories.filter((memory) => !memory.isExample);
}

export function snapshotHasPersonalLife(doc: ArchiveDocument | null | undefined): boolean {
  if (!doc) return false;
  return doc.profile.onboardingComplete || personalMemories(doc.memories).length > 0;
}

export function mergeMemories(base: Memory[], incoming: Memory[]): Memory[] {
  const merged = new Map<string, Memory>();
  for (const memory of [...base, ...incoming]) {
    const current = merged.get(memory.id);
    if (!current || String(memory.updatedAt) >= String(current.updatedAt)) {
      merged.set(memory.id, memory);
    }
  }
  return [...merged.values()].sort((a, b) => (a.date || a.createdAt).localeCompare(b.date || b.createdAt));
}

export function compactArchiveForQuota(doc: ArchiveDocument): ArchiveDocument {
  return {
    ...doc,
    memories: doc.memories.map((memory) => ({
      ...memory,
      coverOriginal: memory.coverOriginal?.startsWith("data:") ? "" : memory.coverOriginal,
      cover: memory.cover.startsWith("data:") && memory.cover.length > 180_000 ? "" : memory.cover,
    })),
  };
}

export function serializeArchive(doc: ArchiveDocument): string {
  return `${JSON.stringify(doc, null, 2)}\n`;
}

export function archiveFilename(date = new Date()): string {
  const stamp = date.toISOString().slice(0, 10);
  return `旅行档案-${stamp}.json`;
}

export function readArchiveSnapshot(): ArchiveDocument | null {
  try {
    const raw = localStorage.getItem(ARCHIVE_SNAPSHOT_KEY);
    if (!raw) return null;
    return parseArchive(JSON.parse(raw));
  } catch {
    return null;
  }
}

export function writeArchiveSnapshot(doc: ArchiveDocument): boolean {
  const payload = serializeArchive(doc);
  try {
    localStorage.setItem(ARCHIVE_SNAPSHOT_KEY, payload);
    return true;
  } catch {
    try {
      localStorage.setItem(ARCHIVE_SNAPSHOT_KEY, serializeArchive(compactArchiveForQuota(doc)));
      return true;
    } catch {
      return false;
    }
  }
}

export function downloadArchiveFile(doc: ArchiveDocument) {
  const blob = new Blob([serializeArchive(doc)], { type: "application/json" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = archiveFilename();
  link.rel = "noopener";
  document.body.append(link);
  link.click();
  link.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1500);
}
