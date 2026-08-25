export const TRANSITION_KINDS = ["dissolve", "page", "ink", "paper"] as const;

export type TransitionKind = (typeof TRANSITION_KINDS)[number];

export const TRANSITION_BEAT_MS = 840;

export const TRANSITION_TIMINGS: Record<TransitionKind, { cover: number; reveal: number }> = {
  dissolve: { cover: 640, reveal: TRANSITION_BEAT_MS },
  page: { cover: 640, reveal: TRANSITION_BEAT_MS },
  ink: { cover: 640, reveal: TRANSITION_BEAT_MS },
  paper: { cover: 300, reveal: 420 },
};

export const REDUCED_MOTION_POLICY = "instant" as const;

export const TRANSITION_MANIFEST = [
  { id: "cover-to-wait", kind: "dissolve" },
  { id: "wait-to-map", kind: "dissolve" },
  { id: "wait-to-onboarding", kind: "dissolve" },
  { id: "onboarding-places-to-entry", kind: "paper" },
  { id: "onboarding-entry-to-map", kind: "ink" },
  { id: "replay-onboarding", kind: "dissolve" },
  { id: "map-to-carousel", kind: "page" },
  { id: "carousel-to-map", kind: "page" },
  { id: "carousel-to-province", kind: "page" },
  { id: "province-to-carousel", kind: "page" },
  { id: "province-to-map", kind: "page" },
  { id: "province-to-archive", kind: "page" },
  { id: "archive-to-province", kind: "page" },
  { id: "open-editor", kind: "paper" },
  { id: "close-editor", kind: "paper" },
  { id: "open-index", kind: "paper" },
  { id: "close-index", kind: "paper" },
  { id: "open-retrospection", kind: "paper" },
  { id: "close-retrospection", kind: "paper" },
  { id: "open-delete-confirmation", kind: "paper" },
  { id: "close-delete-confirmation", kind: "paper" },
  { id: "save-moment-to-map", kind: "ink" },
  { id: "save-retrospection", kind: "ink" },
  { id: "delete-memory", kind: "dissolve" },
  { id: "map-memory-to-archive", kind: "ink" },
  { id: "index-memory-to-archive", kind: "ink" },
  { id: "close-world-change", kind: "paper" },
  { id: "continue-writing", kind: "paper" },
  { id: "open-guide", kind: "paper" },
  { id: "close-guide", kind: "paper" },
  { id: "history-back", kind: "dissolve" },
] as const satisfies ReadonlyArray<{ id: string; kind: TransitionKind }>;
