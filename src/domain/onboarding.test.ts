import assert from "node:assert/strict";
import { test } from "node:test";
import { buildArchive, emptyArchiveProfile, snapshotHasPersonalLife } from "../data/archive-document.ts";
import { normalizeVisitedProvinceNames, shouldEnterExistingLife } from "./onboarding.ts";
import type { Memory } from "../data/types.ts";

test("visited province choices are trimmed, de-duplicated, and stable", () => {
  assert.deepEqual(normalizeVisitedProvinceNames(["广东", " 浙江 ", "广东", ""]), [
    "广东",
    "浙江",
  ]);
});

test("invalid stored choices safely become an empty selection", () => {
  assert.deepEqual(normalizeVisitedProvinceNames({ 广东: true }), []);
});

test("a new native archive never inherits a stale browser onboarding flag", () => {
  assert.equal(
    shouldEnterExistingLife({
      native: true,
      localCompleted: true,
      nativeOnboardingComplete: false,
      nativePersonalCount: 0,
    }),
    false,
  );
  assert.equal(
    shouldEnterExistingLife({
      native: true,
      localCompleted: false,
      nativeOnboardingComplete: true,
      nativePersonalCount: 0,
    }),
    true,
  );
});

test("a saved personal page counts as a life already begun", () => {
  const memory = {
    id: "memory-1",
    city: "杭州",
    province: "浙江省",
    country: "中国",
    lat: 30,
    lng: 120,
    date: "2024-01",
    dateLabel: "2024年",
    title: "雨停了。",
    oneLine: "雨停了。",
    chapter: "",
    story: "",
    reflection: "",
    subjectiveEvaluation: "",
    evaluationReason: "",
    selfState: "",
    tags: [],
    people: [],
    emotion: [],
    cover: "",
    retrospections: [],
    isExample: false,
    createdAt: "2024-01-01T00:00:00.000Z",
    updatedAt: "2024-01-01T00:00:00.000Z",
  } satisfies Memory;
  assert.equal(snapshotHasPersonalLife(buildArchive(emptyArchiveProfile(), [memory])), true);
  assert.equal(
    snapshotHasPersonalLife(buildArchive(emptyArchiveProfile(), [{ ...memory, isExample: true }])),
    false,
  );
});
