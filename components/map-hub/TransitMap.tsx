"use client";

import { Bike, BusFront, CarFront, Landmark, LocateFixed, MapPin, Minus, Plus, TrainFront } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { useI18n } from "@/lib/i18n";
import { mappedStations, mapBounds, type LocalPlace, type MapPoint, type RouteLeg } from "@/lib/services/map-gateway";
import { useTheme } from "@/lib/theme";
import { stationName } from "./map-copy";
import "./transit-map.css";

const width = 1000;
const height = 600;
const zoomLevels = [1, 1.25, 1.55, 1.9] as const;
const pinIds = ["alambagh", "charbagh", "hazratganj", "badshahnagar", "indira-nagar"];

const palettes = {
  light: { land: "#e8eddf", block: "#d9e3d4", roads: "#fcfaf0", main: "#f6f2df", park: "#c5dcbf", river: "#a6c9c8", rail: "#a35b4c", route: "#9a6b12", bus: "#136b54", ink: "#426263" },
  dark: { land: "#172c24", block: "#203a2e", roads: "#365044", main: "#496052", park: "#284a36", river: "#284d50", rail: "#d48c72", route: "#f2c66d", bus: "#92ddbd", ink: "#a9c6c7" },
};

function project({ lat, lng }: MapPoint) {
  const { south, north, west, east } = mapBounds;
  return {
    x: 60 + (lng - west) / (east - west) * (width - 120),
    y: 46 + (north - lat) / (north - south) * (height - 92),
  };
}

function pinStyle(point: MapPoint) {
  const { x, y } = project(point);
  return { left: `${x / width * 100}%`, top: `${y / height * 100}%` };
}

function polyline(context: CanvasRenderingContext2D, points: MapPoint[]) {
  context.beginPath();
  points.forEach((point, index) => {
    const { x, y } = project(point);
    if (index === 0) context.moveTo(x, y);
    else context.lineTo(x, y);
  });
  context.stroke();
}

function drawStreets(context: CanvasRenderingContext2D, colors: typeof palettes.light) {
  context.fillStyle = colors.land;
  context.fillRect(0, 0, width, height);
  const districts = [
    { x: 40, y: 30, angle: -.18, columns: 10, rows: 7 },
    { x: 535, y: -10, angle: .13, columns: 12, rows: 6 },
    { x: -25, y: 345, angle: -.08, columns: 11, rows: 8 },
    { x: 450, y: 280, angle: -.21, columns: 15, rows: 10 },
  ];
  districts.forEach(({ x, y, angle, columns, rows }) => {
    context.save();
    context.translate(x, y);
    context.rotate(angle);
    for (let row = 0; row < rows; row++) {
      for (let column = 0; column < columns; column++) {
        context.fillStyle = (row * 7 + column * 3) % 13 === 0 ? colors.park : colors.block;
        const stagger = row % 2 === 0 ? 0 : 12;
        context.fillRect(column * 45 + stagger, row * 36, 39, 30);
        context.strokeStyle = colors.roads;
        context.lineWidth = 2;
        context.strokeRect(column * 45 + stagger, row * 36, 39, 30);
      }
    }
    context.restore();
  });

  context.strokeStyle = colors.main;
  context.lineWidth = 8;
  [[-30, 344, 154, 312, 490, 370, 1030, 458], [92, 635, 245, 505, 455, 322, 630, -25],
    [755, 628, 656, 486, 777, 302, 1006, 176]].forEach(([x, y, a, b, c, d, e, f]) => {
    context.beginPath();
    context.moveTo(x, y);
    context.bezierCurveTo(a, b, c, d, e, f);
    context.stroke();
  });
}

function drawRail(context: CanvasRenderingContext2D, colors: typeof palettes.light) {
  context.strokeStyle = colors.land;
  context.lineWidth = 10;
  const rail = mappedStations.map(({ point }) => point);
  polyline(context, rail);
  context.strokeStyle = colors.rail;
  context.lineWidth = 4;
  polyline(context, rail);
  rail.forEach((point) => {
    const { x, y } = project(point);
    context.beginPath();
    context.arc(x, y, 5, 0, Math.PI * 2);
    context.fillStyle = colors.land;
    context.fill();
    context.strokeStyle = colors.rail;
    context.lineWidth = 3;
    context.stroke();
  });
}

function drawMap(context: CanvasRenderingContext2D, colors: typeof palettes.light, legs: RouteLeg[], river: string, roadPaths?: MapPoint[][]) {
  drawStreets(context, colors);
  context.lineCap = "round";
  context.lineJoin = "round";
  context.beginPath();
  context.moveTo(-20, 110);
  context.bezierCurveTo(185, 20, 196, 182, 372, 169);
  context.bezierCurveTo(552, 159, 552, 81, 659, 204);
  context.bezierCurveTo(781, 341, 859, 264, 1018, 350);
  context.strokeStyle = colors.park;
  context.lineWidth = 48;
  context.stroke();
  context.strokeStyle = colors.river;
  context.lineWidth = 29;
  context.stroke();
  context.font = "italic 17px system-ui";
  context.fillStyle = colors.ink;
  context.fillText(river, 263, 158);

  if (roadPaths) {
    roadPaths.forEach((path) => {
      context.strokeStyle = colors.land;
      context.lineWidth = 10;
      polyline(context, path);
      context.strokeStyle = colors.bus;
      context.lineWidth = 5;
      polyline(context, path);
    });
  } else drawRail(context, colors);
  legs.forEach(({ mode, points }) => {
    context.strokeStyle = colors.land;
    context.lineWidth = 12;
    polyline(context, points);
    context.strokeStyle = colors.route;
    context.lineWidth = 6;
    context.setLineDash(mode === "metro" ? [] : [9, 8]);
    polyline(context, points);
    context.setLineDash([]);
  });
}

function MapBackdrop({ legs, roadPaths }: { legs: RouteLeg[]; roadPaths?: MapPoint[][] }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const { resolvedTheme } = useTheme();
  const { t } = useI18n();
  const river = t("mapHub.river");
  useEffect(() => {
    const context = canvas.current?.getContext("2d");
    if (context) drawMap(context, palettes[resolvedTheme], legs, river, roadPaths);
  }, [resolvedTheme, legs, river, roadPaths]);

  return <canvas ref={canvas} width={width} height={height} aria-hidden="true" />;
}

export type VehicleMarker = { id: string; point: MapPoint; label: string; kind: "bus" | "rickshaw" | "bike" };
const vehicleIcons = { bus: BusFront, rickshaw: CarFront, bike: Bike };

export function TransitMap({ origin, stationId, selectedPlace, legs, onSelect, deviceLocation, roadPaths, vehicles, landmarks }: {
  origin: MapPoint;
  stationId: string;
  selectedPlace?: LocalPlace;
  legs: RouteLeg[];
  onSelect: (stationId: string) => void;
  deviceLocation: boolean;
  roadPaths?: MapPoint[][];
  vehicles?: VehicleMarker[];
  landmarks?: readonly LocalPlace[];
}) {
  const { t, language } = useI18n();
  const [zoom, setZoom] = useState(0);
  const scale = zoomLevels[zoom];
  const center = project(origin);
  const anchor = pinStyle(origin);
  const pins = mappedStations.filter(({ station }) => pinIds.includes(station.id) || station.id === stationId);

  function inViewport(point: MapPoint) {
    const { x, y } = project(point);
    const screenX = center.x + (x - center.x) * scale;
    const screenY = center.y + (y - center.y) * scale;
    return screenX > 18 && screenX < width - 18 && screenY > 18 && screenY < height - 18;
  }

  // Replace the schematic viewport with Mapbox GL or Leaflet here. Keep the
  // controls, selection model, and route legs shared with the surrounding UI.
  return <div className="map-hub-viewport" data-layer={roadPaths ? "road" : "metro"}>
    <div className="map-hub-scene" style={{ transform: `scale(${scale})`, transformOrigin: `${anchor.left} ${anchor.top}` }}>
      <MapBackdrop legs={legs} roadPaths={roadPaths} />
      {pins.map(({ station, point }) => <button type="button" className="map-hub-pin"
        key={station.id} style={pinStyle(point)} aria-label={stationName(station, language)} hidden={!inViewport(point)}
        aria-pressed={station.id === stationId} onClick={() => onSelect(station.id)}>
        <span><TrainFront size={16} aria-hidden="true" /></span>
      </button>)}
      <span className="map-hub-origin" style={anchor} role="img"
        aria-label={deviceLocation ? t("mapHub.you") : t("mapHub.location.demo")} />
      {selectedPlace && <span className="map-hub-destination" style={pinStyle(selectedPlace.point)} role="img"
        aria-label={selectedPlace.name[language === "en" ? 0 : 1]}><MapPin size={19} aria-hidden="true" /></span>}
      {landmarks?.map((place, index) => <span key={place.id} className="map-hub-landmark" data-offset={index % 2}
        style={pinStyle(place.point)} role="img" aria-label={place.name[language === "en" ? 0 : 1]} hidden={!inViewport(place.point)}>
        <Landmark size={15} aria-hidden="true" />
      </span>)}
      {vehicles?.map((vehicle) => {
        const Icon = vehicleIcons[vehicle.kind];
        return <span key={vehicle.id} className="map-hub-vehicle" data-kind={vehicle.kind} style={pinStyle(vehicle.point)}
          role="img" aria-label={vehicle.label} hidden={!inViewport(vehicle.point)}>
          <Icon size={16} aria-hidden="true" />
        </span>;
      })}
    </div>
    <span className="map-hub-preview">{t("mapHub.preview")}</span>
    <div className="map-hub-map-controls">
      <button type="button" onClick={() => setZoom((value) => value + 1)} disabled={zoom === zoomLevels.length - 1}
        aria-label={t("mapHub.zoomIn")}><Plus size={20} aria-hidden="true" /></button>
      <button type="button" onClick={() => setZoom((value) => value - 1)} disabled={zoom === 0}
        aria-label={t("mapHub.zoomOut")}><Minus size={20} aria-hidden="true" /></button>
      <button type="button" onClick={() => setZoom(0)} aria-label={t("mapHub.fit")}><LocateFixed size={19} aria-hidden="true" /></button>
    </div>
  </div>;
}
