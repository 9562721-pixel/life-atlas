import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import {
  REDUCED_MOTION_POLICY,
  TRANSITION_BEAT_MS,
  TRANSITION_KINDS,
  TRANSITION_MANIFEST,
  TRANSITION_TIMINGS,
} from "./transitions.ts";

const REQUIRED_FLOWS = [
  "cover-to-wait",
  "wait-to-map",
  "wait-to-onboarding",
  "onboarding-places-to-entry",
  "onboarding-entry-to-map",
  "replay-onboarding",
  "map-to-carousel",
  "carousel-to-map",
  "carousel-to-province",
  "province-to-carousel",
  "province-to-map",
  "province-to-archive",
  "archive-to-province",
  "open-editor",
  "close-editor",
  "open-index",
  "close-index",
  "open-retrospection",
  "close-retrospection",
  "open-delete-confirmation",
  "close-delete-confirmation",
  "save-moment-to-map",
  "save-retrospection",
  "delete-memory",
  "map-memory-to-archive",
  "index-memory-to-archive",
  "close-world-change",
  "continue-writing",
  "open-guide",
  "close-guide",
  "history-back",
];

test("the transition language has at least three distinct cinematic forms", () => {
  assert.ok(TRANSITION_KINDS.length >= 3);
  assert.equal(new Set(TRANSITION_MANIFEST.map((entry) => entry.kind)).size, 4);
});

test("every scene and overlay change has a declared transition", () => {
  const mapped = new Set<string>(TRANSITION_MANIFEST.map((entry) => entry.id));
  assert.deepEqual(
    REQUIRED_FLOWS.filter((flow) => !mapped.has(flow)),
    [],
  );
});

test("every transition covers the old scene before revealing the new one", () => {
  for (const kind of TRANSITION_KINDS) {
    assert.ok(TRANSITION_TIMINGS[kind].cover > 0);
    assert.ok(TRANSITION_TIMINGS[kind].reveal > 0);
  }
});

test("scene changes share one beat while overlays use a half beat", () => {
  assert.deepEqual(TRANSITION_TIMINGS.dissolve, TRANSITION_TIMINGS.page);
  assert.deepEqual(TRANSITION_TIMINGS.page, TRANSITION_TIMINGS.ink);
  assert.equal(TRANSITION_TIMINGS.ink.reveal, TRANSITION_BEAT_MS);
  assert.equal(TRANSITION_TIMINGS.paper.reveal, TRANSITION_BEAT_MS / 2);
});

test("reduced-motion users get a deliberate instant state change", () => {
  const styles = readFileSync(new URL("../styles.css", import.meta.url), "utf8");
  assert.equal(REDUCED_MOTION_POLICY, "instant");
  assert.match(styles, /prefers-reduced-motion:\s*reduce/);
  assert.match(styles, /\.transition-director--dissolve/);
  assert.match(styles, /\.transition-director--page/);
  assert.match(styles, /\.transition-director--ink/);
  assert.match(styles, /\.transition-director--paper/);
});
