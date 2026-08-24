export const VISUAL_SKINS = ["archive", "realist"] as const;

export type VisualSkin = (typeof VISUAL_SKINS)[number];

export const DEFAULT_VISUAL_SKIN: VisualSkin = "archive";

export function isVisualSkin(value: string | null): value is VisualSkin {
  return value === "archive" || value === "realist";
}

export function readVisualSkin(): VisualSkin {
  try {
    const saved = localStorage.getItem("life-atlas.visual-skin");
    return isVisualSkin(saved) ? saved : DEFAULT_VISUAL_SKIN;
  } catch {
    return DEFAULT_VISUAL_SKIN;
  }
}
