import assert from "node:assert/strict";
import test from "node:test";
import {
  archiveFilename,
  buildArchive,
  compactArchiveForQuota,
  coerceMemory,
  emptyArchiveProfile,
  mergeMemories,
  parseArchive,
  personalMemories,
  serializeArchive,
  snapshotHasPersonalLife,
} from "./archive-document.ts";
import type { Memory } from "./types.ts";

function sample(overrides: Partial<Memory> = {}): Memory {
  return {
    id: "memory-dalian",
    city: "大连",
    province: "辽宁省",
    country: "中国",
    lat: 38.9,
    lng: 121.6,
    date: "2024-05",
    dateLabel: "2024年春",
    title: "海风很大。",
    oneLine: "海风很大。",
    chapter: "",
    story: "站了很久。",
    reflection: "",
    subjectiveEvaluation: "",
    evaluationReason: "",
    selfState: "刚离开家",
    tags: ["海"],
    people: [],
    emotion: ["平静"],
    cover: "",
    retrospections: [],
    isExample: false,
    createdAt: "2024-05-01T00:00:00.000Z",
    updatedAt: "2024-05-01T00:00:00.000Z",
    ...overrides,
  };
}

test("parseArchive restores a versioned local archive and ignores junk", () => {
  const parsed = parseArchive({
    kind: "travel-archive",
    version: 1,
    exportedAt: "2026-08-25T00:00:00.000Z",
    profile: {
      onboardingComplete: true,
      visitedProvinceNames: ["广东", " 广东 ", ""],
      lastGate: "open",
      visualSkin: "archive",
      removedIds: ["memory-old"],
    },
    memories: [sample(), { city: "", title: "" }, "nope"],
  });
  assert.ok(parsed);
  assert.equal(parsed.profile.onboardingComplete, true);
  assert.deepEqual(parsed.profile.visitedProvinceNames, ["广东"]);
  assert.equal(parsed.profile.lastGate, "open");
  assert.equal(parsed.memories.length, 1);
  assert.equal(parsed.memories[0]?.city, "大连");
  assert.equal(parseArchive({ kind: "other-app", memories: [] }), null);
  assert.equal(parseArchive("nope"), null);
});

test("mergeMemories keeps the newer page for the same id", () => {
  const older = sample({ updatedAt: "2024-01-01T00:00:00.000Z", story: "旧的。" });
  const newer = sample({ updatedAt: "2025-01-01T00:00:00.000Z", story: "新的。" });
  const merged = mergeMemories([older, sample({ id: "memory-other", city: "广州" })], [newer]);
  assert.equal(merged.find((item) => item.id === "memory-dalian")?.story, "新的。");
  assert.equal(merged.length, 2);
});

test("snapshotHasPersonalLife treats written pages and finished onboarding as a returning life", () => {
  assert.equal(snapshotHasPersonalLife(null), false);
  assert.equal(
    snapshotHasPersonalLife(
      buildArchive(emptyArchiveProfile({ onboardingComplete: true }), [sample({ isExample: true })]),
    ),
    true,
  );
  assert.equal(
    snapshotHasPersonalLife(buildArchive(emptyArchiveProfile(), [sample({ isExample: false })])),
    true,
  );
  assert.equal(
    snapshotHasPersonalLife(buildArchive(emptyArchiveProfile(), [sample({ isExample: true })])),
    false,
  );
});

test("compactArchiveForQuota strips embedded originals but keeps ordinary covers", () => {
  const compact = compactArchiveForQuota(
    buildArchive(emptyArchiveProfile(), [
      sample({
        cover: `data:image/jpeg;base64,${"a".repeat(200_000)}`,
        coverOriginal: "data:image/jpeg;base64,huge",
      }),
      sample({ id: "memory-file", cover: "/assets/atmosphere-guangzhou.jpg", coverOriginal: "/kept.jpg" }),
    ]),
  );
  assert.equal(compact.memories[0]?.cover, "");
  assert.equal(compact.memories[0]?.coverOriginal, "");
  assert.equal(compact.memories[1]?.cover, "/assets/atmosphere-guangzhou.jpg");
  assert.equal(compact.memories[1]?.coverOriginal, "/kept.jpg");
});

test("serializeArchive is stable JSON and filename stays dated", () => {
  const doc = buildArchive(emptyArchiveProfile({ onboardingComplete: true }), [sample()]);
  const again = parseArchive(JSON.parse(serializeArchive(doc)));
  assert.equal(again?.memories[0]?.city, "大连");
  assert.equal(personalMemories(doc.memories).length, 1);
  assert.equal(archiveFilename(new Date("2026-08-25T12:00:00.000Z")), "旅行档案-2026-08-25.json");
  assert.ok(coerceMemory({ city: " 杭州 ", title: "雨停了。" })?.city === "杭州");
});
