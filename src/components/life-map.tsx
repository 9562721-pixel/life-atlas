import { useEffect, useMemo, useRef, useState } from "react";
import { CircleMarker, GeoJSON, MapContainer, useMap } from "react-leaflet";
import type { Feature, FeatureCollection, Geometry } from "geojson";
import type { Layer, LatLngBounds, LeafletMouseEvent, PathOptions } from "leaflet";
import { DomEvent, geoJSON as createGeoJSONLayer } from "leaflet";
import type { Memory } from "@/data/types";
import { shortProvinceName, type ProvincePlace } from "@/data/place";
import type { VisualSkin } from "./visual-skin";

type ProvinceProperties = {
  name?: string;
};

export type LifeMapProps = {
  memories: Memory[];
  selectedMemory: Memory | null;
  onSelectMemory: (id: string) => void;
  onSelectProvince: (place: ProvincePlace) => void;
  layoutKey: string;
  focus?: string | null;
  onFocusEnd?: () => void;
  visualSkin?: VisualSkin;
};

const LABEL_OFFSET: Record<string, [number, number]> = {
  北京: [0, -12],
  天津: [22, 14],
  上海: [18, 6],
  香港: [16, 12],
  澳门: [-12, 16],
  海南: [0, 12],
  重庆: [8, 12],
  宁夏: [0, 4],
};

function FlyToFocus({ focus, onFocusEnd }: { focus: string | null; onFocusEnd?: () => void }) {
  const map = useMap();
  const ended = useRef(onFocusEnd);
  ended.current = onFocusEnd;
  useEffect(() => {
    if (!focus) return undefined;
    const [lat, lng, zoom] = focus.split(",").map(Number);
    let closed = false;
    const finish = () => {
      if (closed) return;
      closed = true;
      ended.current?.();
    };
    map.flyTo([lat, lng], zoom || 6, { duration: 1.15, easeLinearity: 0.22 });
    map.once("moveend", finish);
    const timer = window.setTimeout(finish, 1500);
    return () => {
      map.off("moveend", finish);
      window.clearTimeout(timer);
    };
  }, [focus, map]);
  return null;
}

function MapInvalidate({ layoutKey }: { layoutKey: string }) {
  const map = useMap();
  useEffect(() => {
    const container = map.getContainer();
    container.style.background = "transparent";
    const resize = () => map.invalidateSize();
    resize();
    const observer = new ResizeObserver(resize);
    observer.observe(container);
    const timer = window.setTimeout(resize, 240);
    return () => {
      observer.disconnect();
      window.clearTimeout(timer);
    };
  }, [map, layoutKey]);
  return null;
}

function FitGeography({
  geography,
  layoutKey,
}: {
  geography: FeatureCollection | null;
  layoutKey: string;
}) {
  const map = useMap();

  useEffect(() => {
    if (!geography) return undefined;
    const bounds = createGeoJSONLayer(geography).getBounds();
    const fit = () => {
      map.invalidateSize({ animate: false });
      map.fitBounds(bounds, {
        animate: false,
        paddingTopLeft: [42, 42],
        paddingBottomRight: [42, 42],
        maxZoom: 4,
      });
    };
    fit();
    const observer = new ResizeObserver(() => window.requestAnimationFrame(fit));
    observer.observe(map.getContainer());
    const timer = window.setTimeout(fit, 260);
    return () => {
      observer.disconnect();
      window.clearTimeout(timer);
    };
  }, [geography, layoutKey, map]);

  return null;
}

type BoundedLayer = Layer & {
  getBounds: () => LatLngBounds;
  setStyle: (style: PathOptions) => void;
};

function hasBounds(layer: Layer): layer is BoundedLayer {
  return (
    typeof (layer as BoundedLayer).getBounds === "function" &&
    typeof (layer as BoundedLayer).setStyle === "function"
  );
}

function AtlasPanes() {
  const map = useMap();
  map.getContainer().style.background = "transparent";
  if (!map.getPane("atlas")) {
    const atlas = map.createPane("atlas");
    atlas.style.zIndex = "390";
    atlas.style.background = "transparent";
  }
  if (!map.getPane("ink")) {
    const ink = map.createPane("ink");
    ink.style.zIndex = "410";
    ink.style.background = "transparent";
  }
  return null;
}

function provinceStyleFor(
  visited: boolean,
  selected: boolean,
  visualSkin: VisualSkin = "realist",
): PathOptions {
  if (visualSkin === "archive") {
    if (selected) {
      return {
        color: "#7c362c",
        weight: 1.55,
        opacity: 0.96,
        fillColor: "#a84938",
        fillOpacity: 0.2,
        lineCap: "round",
        lineJoin: "round",
      };
    }
    if (visited) {
      return {
        color: "#806453",
        weight: 1.05,
        opacity: 0.82,
        fillColor: "#a84938",
        fillOpacity: 0.12,
        lineCap: "round",
        lineJoin: "round",
      };
    }
    return {
      color: "#8f8374",
      weight: 0.78,
      opacity: 0.52,
      fillColor: "#e7dcc8",
      fillOpacity: 0.06,
      lineCap: "round",
      lineJoin: "round",
    };
  }
  if (selected) {
    return {
      color: "#7a3a28",
      weight: 1.8,
      opacity: 0.95,
      fillColor: "#c45c48",
      fillOpacity: 0.38,
      lineCap: "round",
      lineJoin: "round",
    };
  }
  if (visited) {
    // 茶渍晕开：静态柔边色块
    return {
      color: "#8a5a48",
      weight: 1.15,
      opacity: 0.82,
      fillColor: "#c45c48",
      fillOpacity: 0.22,
      lineCap: "round",
      lineJoin: "round",
    };
  }
  // 未点亮：完整轮廓 + 极淡
  return {
    color: "#9a9084",
    weight: 0.95,
    opacity: 0.45,
    fillColor: "#f4efe4",
    fillOpacity: 0.12,
    lineCap: "round",
    lineJoin: "round",
  };
}

export function LifeMap({
  memories,
  selectedMemory,
  onSelectMemory,
  onSelectProvince,
  layoutKey,
  focus = null,
  onFocusEnd,
  visualSkin = "realist",
}: LifeMapProps) {
  const [geography, setGeography] = useState<FeatureCollection | null>(null);
  const [hovered, setHovered] = useState<{ shortName: string; visited: boolean } | null>(null);

  useEffect(() => {
    fetch("/geography/china-provinces.geojson")
      .then((response) => response.json())
      .then((data: FeatureCollection) => setGeography(data))
      .catch(() => setGeography(null));
  }, []);

  const visitedProvinces = useMemo(
    () => new Set(memories.map((memory) => shortProvinceName(memory.province))),
    [memories],
  );
  const selectedProvince = selectedMemory ? shortProvinceName(selectedMemory.province) : "";
  const lastStay = useMemo(() => {
    if (!memories.length) return null;
    return memories.reduce((latest, item) =>
      (item.date || item.updatedAt) > (latest.date || latest.updatedAt) ? item : latest,
    );
  }, [memories]);
  const geographyKey = `${visualSkin}|${[...visitedProvinces].sort().join("|")}|${selectedProvince}`;

  const provinceStyle = (feature?: Feature<Geometry, ProvinceProperties>) => {
    const shortName = shortProvinceName(feature?.properties?.name || "");
    return provinceStyleFor(
      visitedProvinces.has(shortName),
      shortName === selectedProvince,
      visualSkin,
    );
  };

  return (
    <>
      <MapContainer
        center={[35.2, 104.2]}
        zoom={4}
        zoomSnap={0.25}
        minZoom={3}
        maxZoom={8}
        zoomControl={false}
        scrollWheelZoom
        className="life-map"
        attributionControl={false}
      >
        <AtlasPanes />
        <FlyToFocus focus={focus} onFocusEnd={onFocusEnd} />
        <FitGeography geography={geography} layoutKey={layoutKey} />
        {geography && (
          <GeoJSON
            key={geographyKey}
            pane="atlas"
            data={geography}
            style={provinceStyle}
            onEachFeature={(feature, layer) => {
              const name = (feature.properties as ProvinceProperties | null)?.name;
              if (!name || !hasBounds(layer)) return;
              const shortName = shortProvinceName(name);
              const visited = visitedProvinces.has(shortName);
              const bounds = layer.getBounds();
              const span =
                (bounds.getEast() - bounds.getWest()) * (bounds.getNorth() - bounds.getSouth());
              const center = bounds.getCenter();
              const offset = LABEL_OFFSET[shortName];
              layer.bindTooltip(shortName, {
                permanent: true,
                direction: "center",
                offset: offset ?? [0, 0],
                className: [
                  "province-label",
                  visited ? "province-label--lit" : "province-label--blank",
                  span < 0.9 ? "province-label--small" : "",
                  span < 0.28 ? "province-label--tiny" : "",
                ]
                  .filter(Boolean)
                  .join(" "),
                opacity: 1,
              });
              layer.on("mouseover", () => {
                const isSelected = shortName === selectedProvince;
                layer.setStyle({
                  ...provinceStyleFor(visited, isSelected, visualSkin),
                  fillColor: visualSkin === "archive" ? "#a84938" : "#c45c48",
                  fillOpacity:
                    visualSkin === "archive"
                      ? visited || isSelected
                        ? 0.24
                        : 0.1
                      : visited || isSelected
                        ? 0.42
                        : 0.18,
                  opacity: 1,
                  weight: visited ? 1.6 : 1.25,
                });
                setHovered({ shortName, visited });
              });
              layer.on("mouseout", () => {
                layer.setStyle(
                  provinceStyleFor(visited, shortName === selectedProvince, visualSkin),
                );
                setHovered((current) => (current?.shortName === shortName ? null : current));
              });
              layer.on("click", () => {
                onSelectProvince({
                  province: name,
                  shortName,
                  lat: center.lat,
                  lng: center.lng,
                });
              });
            }}
          />
        )}
        {lastStay && (
          <CircleMarker
            key={lastStay.id}
            pane="ink"
            center={[lastStay.lat, lastStay.lng]}
            radius={7}
            pathOptions={{
              color: visualSkin === "archive" ? "#eadfcb" : "#f4efe4",
              weight: 2,
              fillColor: visualSkin === "archive" ? "#9d3e32" : "#c35436",
              fillOpacity: 1,
            }}
            eventHandlers={{
              click: (event: LeafletMouseEvent) => {
                DomEvent.stopPropagation(event.originalEvent);
                onSelectMemory(lastStay.id);
              },
            }}
          />
        )}
        <MapInvalidate layoutKey={layoutKey} />
      </MapContainer>
      {hovered && (
        <p className={hovered.visited ? "ink-hover ink-hover--lit" : "ink-hover"} role="status">
          <strong>{hovered.shortName}</strong>
          <span>{hovered.visited ? "还留着温度" : "还合着"}</span>
        </p>
      )}
    </>
  );
}
