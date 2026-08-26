import { readArchiveSnapshot, snapshotHasPersonalLife } from "../data/archive-document.ts";

export const VISITED_PROVINCES_STORAGE_KEY = "life-atlas.visited-provinces.v1";
export const ONBOARDING_STORAGE_KEY = "life-atlas.onboarding.v1.4";
export const LAST_GATE_STORAGE_KEY = "life-atlas.last-gate.v1";

export type PersistedGate = "map" | "open";

export function normalizeVisitedProvinceNames(value: unknown): string[] {
  if (!Array.isArray(value)) return [];
  return [...new Set(value.map(String).map((item) => item.trim()).filter(Boolean))].sort((a, b) =>
    a.localeCompare(b, "zh-CN"),
  );
}

export function readVisitedProvinceNames(): string[] {
  try {
    return normalizeVisitedProvinceNames(
      JSON.parse(localStorage.getItem(VISITED_PROVINCES_STORAGE_KEY) || "[]"),
    );
  } catch {
    return [];
  }
}

export function writeVisitedProvinceNames(names: Iterable<string>) {
  const normalized = normalizeVisitedProvinceNames([...names]);
  try {
    localStorage.setItem(VISITED_PROVINCES_STORAGE_KEY, JSON.stringify(normalized));
  } catch {
    /* Local preview may run with storage disabled. The current session still works. */
  }
  return normalized;
}

export function hasCompletedOnboarding() {
  try {
    if (localStorage.getItem(ONBOARDING_STORAGE_KEY) === "complete") return true;
  } catch {
    /* ignore unavailable storage */
  }
  return snapshotHasPersonalLife(readArchiveSnapshot());
}

export function markOnboardingComplete() {
  try {
    localStorage.setItem(ONBOARDING_STORAGE_KEY, "complete");
  } catch {
    /* ignore unavailable storage */
  }
}

export function shouldEnterExistingLife({
  native,
  localCompleted,
  nativeOnboardingComplete,
  nativePersonalCount,
}: {
  native: boolean;
  localCompleted: boolean;
  nativeOnboardingComplete?: boolean;
  nativePersonalCount?: number;
}) {
  if (!native) return localCompleted;
  return Boolean(nativeOnboardingComplete || (nativePersonalCount || 0) > 0);
}

export function readLastGate(): PersistedGate | null {
  try {
    const saved = localStorage.getItem(LAST_GATE_STORAGE_KEY) || sessionStorage.getItem("atlas.gate");
    if (saved === "map" || saved === "open") return saved;
  } catch {
    /* ignore */
  }
  return null;
}

export function writeLastGate(gate: string) {
  if (gate !== "map" && gate !== "open") return;
  try {
    localStorage.setItem(LAST_GATE_STORAGE_KEY, gate);
    sessionStorage.setItem("atlas.gate", gate);
  } catch {
    /* ignore unavailable storage */
  }
}

export function isReturningVisitor() {
  if (hasCompletedOnboarding()) return true;
  try {
    const last = readLastGate();
    if (last) return true;
  } catch {
    /* ignore */
  }
  return snapshotHasPersonalLife(readArchiveSnapshot());
}

export function initialGate(): "cover" | PersistedGate {
  if (!isReturningVisitor()) return "cover";
  return readLastGate() || "map";
}
