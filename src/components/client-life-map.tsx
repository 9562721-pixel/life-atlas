import { useEffect, useState, type ComponentType } from "react";
import type { LifeMapProps } from "./life-map";

export function ClientLifeMap(props: LifeMapProps) {
  const [MapView, setMapView] = useState<ComponentType<LifeMapProps> | null>(null);

  useEffect(() => {
    let cancelled = false;
    void import("./life-map").then((module) => {
      if (!cancelled) setMapView(() => module.LifeMap);
    });
    return () => {
      cancelled = true;
    };
  }, []);

  if (!MapView) return <div className="life-map" aria-hidden="true" />;
  return <MapView {...props} />;
}
