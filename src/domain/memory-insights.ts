import type { Memory } from "@/data/types";

export type LifeStats = {
  moments: number;
  cities: number;
  lifeStates: number;
};

export function personalMemories(memories: Memory[]): Memory[] {
  return memories.filter((memory) => !memory.isExample);
}

export function buildLifeStats(memories: Memory[]): LifeStats {
  const cities = new Set<string>();
  const states = new Set<string>();
  const own = personalMemories(memories);

  for (const memory of own) {
    const place = memory.city.trim() || memory.province.trim();
    if (place) cities.add(place);
    if (memory.selfState.trim()) {
      states.add(memory.selfState.trim());
    } else {
      memory.emotion.forEach((emotion) => {
        if (emotion.trim()) states.add(emotion.trim());
      });
    }
  }

  return {
    moments: own.length,
    cities: cities.size,
    lifeStates: states.size,
  };
}

export function recallCandidate(memories: Memory[]): Memory | null {
  const own = personalMemories(memories);
  if (!own.length) return null;
  return (
    [...own].sort((a, b) => {
      const left = a.date || a.createdAt;
      const right = b.date || b.createdAt;
      return left.localeCompare(right);
    })[0] ?? null
  );
}
