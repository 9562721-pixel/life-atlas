export const VISITED_PROVINCES_STORAGE_KEY = "life-atlas.visited-provinces.v1";
export const ONBOARDING_STORAGE_KEY = "life-atlas.onboarding.v1.4";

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
    return localStorage.getItem(ONBOARDING_STORAGE_KEY) === "complete";
  } catch {
    return false;
  }
}

export function markOnboardingComplete() {
  try {
    localStorage.setItem(ONBOARDING_STORAGE_KEY, "complete");
  } catch {
    /* ignore unavailable storage */
  }
}
