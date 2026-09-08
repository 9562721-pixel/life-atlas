import assert from "node:assert/strict";
import test from "node:test";
import type { Memory } from "../data/types.ts";
import { buildLifeStats, recallCandidate } from "./memory-insights.ts";

function memory(overrides: Partial<Memory>): Memory {
  return {
    id: "memory-1",
    city: "哈尔滨",
    province: "黑龙江省",
    country: "中国",
    lat: 45.8,
    lng: 126.5,
    date: "2019-01",
    dateLabel: "2019年冬",
    title: "那一天",
    oneLine: "那一天",
    chapter: "",
    story: "",
    reflection: "",
    subjectiveEvaluation: "",
    evaluationReason: "",
    selfState: "第一次离家",
    tags: [],
    people: [],
    emotion: [],
    cover: "",
    retrospections: [],
    isExample: false,
    createdAt: "2019-01-01T00:00:00.000Z",
    updatedAt: "2019-01-01T00:00:00.000Z",
    ...overrides,
  };
}

test("counts moments, unique cities, and life states", () => {
  const stats = buildLifeStats([
    memory({ id: "a" }),
    memory({ id: "b", city: "广州", selfState: "重新开始" }),
    memory({ id: "c", city: "广州", selfState: "重新开始" }),
  ]);
  assert.deepEqual(stats, { moments: 3, cities: 2, lifeStates: 2 });
});

test("ignores sample pages when counting a life", () => {
  const stats = buildLifeStats([
    memory({ id: "sample", isExample: true, city: "哈尔滨" }),
    memory({ id: "own", city: "广州", selfState: "重新开始" }),
  ]);
  assert.deepEqual(stats, { moments: 1, cities: 1, lifeStates: 1 });
});

test("selects the earliest personal memory for a retrospective return", () => {
  const earliest = memory({ id: "early", date: "2018-01" });
  const latest = memory({ id: "late", date: "2026-01" });
  const sample = memory({ id: "sample", date: "2010-01", isExample: true });
  assert.equal(recallCandidate([latest, sample, earliest])?.id, "early");
});
