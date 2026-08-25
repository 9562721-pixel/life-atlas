import assert from "node:assert/strict";
import { test } from "node:test";
import { normalizeVisitedProvinceNames } from "./onboarding.ts";

test("visited province choices are trimmed, de-duplicated, and stable", () => {
  assert.deepEqual(normalizeVisitedProvinceNames(["广东", " 浙江 ", "广东", ""]), [
    "广东",
    "浙江",
  ]);
});

test("invalid stored choices safely become an empty selection", () => {
  assert.deepEqual(normalizeVisitedProvinceNames({ 广东: true }), []);
});
