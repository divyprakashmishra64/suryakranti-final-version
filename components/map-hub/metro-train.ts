import type { Map as LeafletMap } from "leaflet";
import { distanceMeters, type MapPoint } from "@/lib/services/map-gateway";

type Leaflet = typeof import("leaflet");
type FacePoint = [number, number];

const size = 112;
const durationMs = 12_000;

function drawTrain(ctx: CanvasRenderingContext2D, angle: number) {
  const along = { x: Math.cos(angle), y: Math.sin(angle) };
  const near = along.x >= 0 ? 1 : -1;
  const halfWidth = 4.7;
  const bodyTop = 8;
  const face = (points: FacePoint[], color: string) => {
    ctx.beginPath();
    points.forEach(([x, y], index) => { if (index === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y); });
    ctx.closePath();
    ctx.fillStyle = color;
    ctx.fill();
  };
  ctx.clearRect(0, 0, size, size);
  ctx.save();
  ctx.translate(size / 2, size / 2);
  const project = (length: number, across: number, height: number): FacePoint => [
    length * along.x - across * along.y + height * .23,
    length * along.y + across * along.x - height * .83,
  ];
  const cars = along.y >= 0 ? [-25, 0, 25] : [25, 0, -25];
  for (const offset of cars) {
    const front = offset === 25;
    const roof = front ? 8.5 : 11.5;
    const end = front ? 12 : 11.5;
    const at = (length: number, across: number, height: number) => project(offset + length, across, height);
    const side = near * halfWidth;
    const shadow = (length: number, across: number): FacePoint => {
      const [x, y] = at(length, across, 0);
      return [x + 3, y + 4];
    };
    face([shadow(-12, -5), shadow(13, -5), shadow(13, 5), shadow(-12, 5)], "#10253965");
    face([at(-11.5, side, 1.4), at(roof, side, 1.4), at(roof, side, bodyTop), at(-11.5, side, bodyTop)], "#b9c7ce");
    face([at(-11.5, side, 2.5), at(roof, side, 2.5), at(roof, side, 4), at(-11.5, side, 4)], "#b33228");
    for (const window of [-9, -3, 3]) {
      face([at(window, side, 4.8), at(window + 4.2, side, 4.8),
        at(window + 4.2, side, 7), at(window, side, 7)], "#182c3b");
    }
    face([at(-11.5, -halfWidth, bodyTop), at(roof, -halfWidth, bodyTop),
      at(roof, halfWidth, bodyTop), at(-11.5, halfWidth, bodyTop)], "#fff7e4");
    face([at(-5, -1.7, 8.1), at(4.5, -1.7, 8.1), at(4.5, 1.7, 8.1), at(-5, 1.7, 8.1)], "#879ca4");
    if (front) {
      face([at(roof, -halfWidth, bodyTop), at(end, -3.4, 2.6), at(end, 3.4, 2.6), at(roof, halfWidth, bodyTop)], "#a93a30");
      face([at(9, -3.2, 7.3), at(11.4, -2.6, 3.8), at(11.4, 2.6, 3.8), at(9, 3.2, 7.3)], "#102539");
      for (const across of [-2.7, 2.7]) {
        const [x, y] = at(11.9, across, 2.9);
        ctx.fillStyle = "#ffd57d";
        ctx.fillRect(x - .65, y - .55, 1.3, 1.1);
      }
    }
  }
  ctx.restore();
}

function sampleRoute(points: readonly MapPoint[]) {
  let meters = 0;
  const segments = points.slice(1).flatMap((end, index) => {
    const start = points[index];
    const length = distanceMeters(start, end);
    if (length === 0) return [];
    meters += length;
    return [{ start, end, length, until: meters }];
  });
  return (progress: number) => {
    const traveled = meters * progress;
    const segment = segments.find(({ until }) => traveled < until) ?? segments.at(-1);
    if (!segment) return points[0];
    const fraction = (traveled - segment.until + segment.length) / segment.length;
    const { start, end } = segment;
    return { lat: start.lat + (end.lat - start.lat) * fraction, lng: start.lng + (end.lng - start.lng) * fraction };
  };
}

export function mountMetroTrain(L: Leaflet, map: LeafletMap, points: readonly MapPoint[], onStop: () => void) {
  const position = sampleRoute(points);
  const canvas = document.createElement("canvas");
  const ratio = Math.min(window.devicePixelRatio || 1, 2);
  canvas.width = canvas.height = Math.round(size * ratio);
  canvas.style.width = canvas.style.height = `${size}px`;
  canvas.setAttribute("aria-hidden", "true");
  const ctx = canvas.getContext("2d");
  ctx?.scale(canvas.width / size, canvas.height / size);
  const marker = L.marker(position(0), {
    icon: L.divIcon({ className: "metro-train-marker", html: canvas, iconSize: [size, size], iconAnchor: [size / 2, size / 2] }),
    interactive: false, keyboard: false, zIndexOffset: 240,
  }).addTo(map);
  let frame = 0;
  let progress = 0;
  let lastTime = 0;
  let heading = NaN;

  function render() {
    const start = map.project(position(Math.max(0, progress - .006)));
    const end = map.project(position(Math.min(1, progress + .006)));
    const angle = Math.atan2(end.y - start.y, end.x - start.x);
    marker.setLatLng(position(progress));
    if (ctx && !(Math.abs(angle - heading) < .006)) {
      drawTrain(ctx, angle);
      heading = angle;
    }
  }
  function pause() {
    window.cancelAnimationFrame(frame);
    frame = 0;
    lastTime = 0;
  }
  function step(now: number) {
    if (lastTime) progress = Math.min(1, progress + Math.min(now - lastTime, 75) / durationMs);
    lastTime = now;
    render();
    if (progress < 1) frame = window.requestAnimationFrame(step);
    else { pause(); onStop(); }
  }
  function visibility() {
    if (document.hidden && frame) { pause(); onStop(); }
  }
  document.addEventListener("visibilitychange", visibility);
  render();
  return {
    setPlaying(playing: boolean) {
      if (!playing) { pause(); return; }
      if (frame) return;
      if (progress === 1) progress = 0;
      if (progress === 0) {
        map.fitBounds(L.latLngBounds(points.map(({ lat, lng }) => L.latLng(lat, lng))),
          { padding: [46, 46], maxZoom: 16, animate: false });
      }
      render();
      frame = window.requestAnimationFrame(step);
    },
    remove() {
      pause();
      marker.remove();
      document.removeEventListener("visibilitychange", visibility);
    },
  };
}
