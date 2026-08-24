import type { Memory } from "@/data/types";

export type LifeStats = {
  moments: number;
  cities: number;
  lifeStates: number;
};

export function buildLifeStats(memories: Memory[]): LifeStats {
  const cities = new Set<string>();
  const states = new Set<string>();

  for (const memory of memories) {
    if (memory.city.trim()) cities.add(memory.city.trim());
    if (memory.selfState.trim()) {
      states.add(memory.selfState.trim());
    } else {
      memory.emotion.forEach((emotion) => {
        if (emotion.trim()) states.add(emotion.trim());
      });
    }
  }

  return {
    moments: memories.length,
    cities: cities.size,
    lifeStates: states.size,
  };
}

export function recallCandidate(memories: Memory[]): Memory | null {
  if (!memories.length) return null;
  return (
    [...memories].sort((a, b) => {
      const left = a.date || a.createdAt;
      const right = b.date || b.createdAt;
      return left.localeCompare(right);
    })[0] ?? null
  );
}
