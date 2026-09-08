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
  litProvinceNames?: string[];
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
    let disposed = false;
    let frame = 0;
    const resize = () => {
      window.cancelAnimationFrame(frame);
      frame = window.requestAnimationFrame(() => {
        if (disposed || !container.isConnected || !map.getPane("mapPane")) return;
        map.invalidateSize({ animate: false });
      });
    };
    resize();
    const observer = new ResizeObserver(resize);
    observer.observe(container);
    const timer = window.setTimeout(resize, 240);
    return () => {
      disposed = true;
      observer.disconnect();
      window.clearTimeout(timer);
      window.cancelAnimationFrame(frame);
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
    const container = map.getContainer();
    let disposed = false;
    let frame = 0;
    const fit = () => {
      window.cancelAnimationFrame(frame);
      frame = window.requestAnimationFrame(() => {
        if (disposed || !container.isConnected || !map.getPane("mapPane")) return;
        map.invalidateSize({ animate: false });
        map.fitBounds(bounds, {
          animate: false,
          paddingTopLeft: [42, 42],
          paddingBottomRight: [42, 42],
          maxZoom: 4,
        });
      });
    };
    fit();
    const observer = new ResizeObserver(fit);
    observer.observe(container);
    const timer = window.setTimeout(fit, 260);
    return () => {
      disposed = true;
      observer.disconnect();
      window.clearTimeout(timer);
      window.cancelAnimationFrame(frame);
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
  footprint: boolean,
  written: boolean,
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
    if (written) {
      return {
        color: "#7c362c",
        weight: 1.2,
        opacity: 0.9,
        fillColor: "#a84938",
        fillOpacity: 0.16,
        lineCap: "round",
        lineJoin: "round",
      };
    }
    if (footprint) {
      return {
        color: "#806453",
        weight: 1.05,
        opacity: 0.82,
        fillColor: "#c4b39a",
        fillOpacity: 0.08,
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
      color: "#f2e8d9",
      weight: 1.45,
      opacity: 0.98,
      fillColor: "#b96d59",
      fillOpacity: 0.72,
      lineCap: "round",
      lineJoin: "round",
    };
  }
  if (written) {
    return {
      color: "#ddd2c3",
      weight: 1.12,
      opacity: 0.9,
      fillColor: "#9f594b",
      fillOpacity: 0.38,
      lineCap: "round",
      lineJoin: "round",
    };
  }
  if (footprint) {
    return {
      color: "#d3c9bc",
      weight: 0.95,
      opacity: 0.7,
      fillColor: "#c4a090",
      fillOpacity: 0.14,
      lineCap: "round",
      lineJoin: "round",
    };
  }
  return {
    color: "#d3c9bc",
    weight: 0.78,
    opacity: 0.54,
    fillColor: "#f1e8da",
    fillOpacity: 0.055,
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
  litProvinceNames = [],
}: LifeMapProps) {
  const [geography, setGeography] = useState<FeatureCollection | null>(null);

  useEffect(() => {
    fetch("/geography/china-provinces.geojson")
      .then((response) => response.json())
      .then((data: FeatureCollection) => setGeography(data))
      .catch(() => setGeography(null));
  }, []);

  const writtenProvinces = useMemo(
    () =>
      new Set(
        memories
          .filter((memory) => !memory.isExample)
          .map((memory) => shortProvinceName(memory.province)),
      ),
    [memories],
  );
  const footprintProvinces = useMemo(
    () => new Set(litProvinceNames.map(shortProvinceName)),
    [litProvinceNames],
  );
  const selectedProvince = selectedMemory ? shortProvinceName(selectedMemory.province) : "";
  const lastStay = useMemo(() => {
    const own = memories.filter((memory) => !memory.isExample);
    if (!own.length) return null;
    return own.reduce((latest, item) =>
      (item.date || item.updatedAt) > (latest.date || latest.updatedAt) ? item : latest,
    );
  }, [memories]);
  const geographyKey = `${visualSkin}|${[...footprintProvinces].sort().join(",")}|${[...writtenProvinces].sort().join(",")}|${selectedProvince}`;

  const provinceStyle = (feature?: Feature<Geometry, ProvinceProperties>) => {
    const shortName = shortProvinceName(feature?.properties?.name || "");
    return provinceStyleFor(
      footprintProvinces.has(shortName),
      writtenProvinces.has(shortName),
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
              const written = writtenProvinces.has(shortName);
              const footprint = footprintProvinces.has(shortName);
              const visited = written || footprint;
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
                  ...provinceStyleFor(footprint, written, isSelected, visualSkin),
                  fillColor: visualSkin === "archive" ? "#a84938" : "#b96d59",
                  fillOpacity:
                    visualSkin === "archive"
                      ? visited || isSelected
                        ? 0.24
                        : 0.1
                      : visited || isSelected
                        ? 0.68
                        : 0.16,
                  opacity: 1,
                  weight: visited ? 1.6 : 1.25,
                });
              });
              layer.on("mouseout", () => {
                layer.setStyle(
                  provinceStyleFor(
                    footprint,
                    written,
                    shortName === selectedProvince,
                    visualSkin,
                  ),
                );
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
    </>
  );
}
