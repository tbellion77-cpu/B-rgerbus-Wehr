"use client";

// Karte des BürgerBus mit MapLibre: MapTiler-Karten (Satellit mit Beschriftung oder Straßenkarte), 3D-Bus,
// Haltestellen als H-Schilder, Mitfahr-Kamera. Schlüssel: NEXT_PUBLIC_MAPTILER_KEY (nur .env.local bzw. beim
// Hoster, nie im Repo; bei MapTiler auf die eigenen Domains beschränken). Ohne Schlüssel: freie Ersatzkacheln.
import { useEffect, useRef, useState } from "react";
import * as maplibregl from "maplibre-gl";
import type { Map as MLMap, StyleSpecification, LayerSpecification } from "maplibre-gl";
import "maplibre-gl/dist/maplibre-gl.css";
import { createBusLayer } from "./BusLayer3d";
import Region3D from "./Region3D";
import { naechstes } from "./tippen";
import region3d from "@/data/region3d.json";
import s from "./BusMap.module.css";

export interface MapBus {
  id: string;
  lon: number;
  lat: number;
  course: number;
  moving: boolean;
  label: string;
  color: string;
}
export interface MapLine {
  id: string;
  coords: [number, number][];
  color: string;
  width?: number;
  opacity?: number;
}
export type Kamera = "drohne" | "hinterher" | "vorn";
export interface MapPoint {
  id: string;
  lon: number;
  lat: number;
  label: string;
}
/** Liniennummer als Plakette auf der Strecke */
export interface MapBadge {
  id: string;
  lon: number;
  lat: number;
  text: string;
  color: string;
}
export interface MapStop {
  id: string;
  lon: number;
  lat: number;
  /** Haltestelle des Fahrgasts: größer, mit Ring */
  mine?: boolean;
}
type Pad = { top: number; bottom: number; left: number; right: number };

interface Props {
  getBus: () => MapBus[];
  onSelect?: (id: string) => void;
  onStop?: (id: string) => void;
  onLine?: (linie: string) => void;
  /** gewählte Haltestelle: Karte fliegt dorthin */
  fokus?: { lon: number; lat: number } | null;
  lines: MapLine[];
  points?: MapPoint[];
  stops?: MapStop[];
  badges?: MapBadge[];
  /** ändert sich → auf Linien/Punkte zoomen */
  fitKey?: string;
  fitPadding?: Pad;
  /** Mitfahr-Kamera (Zoomstufen wie Google Maps); dx/dy: Bus so viele Pixel neben/über der Mitte zeigen */
  follow?: { tilt: number; zoom: number; dx?: number; dy?: number } | null;
  /** false: Karte ist verdeckt und ruht */
  aktiv?: boolean;
  /** Start in der 3D-Welt mit echtem Wetter */
  start3d?: boolean;
  onBase?: (drei: boolean) => void;
  /** Blick beim Mitfahren (nur 3D) */
  kamera?: Kamera;
  className?: string;
}

const KEY = process.env.NEXT_PUBLIC_MAPTILER_KEY ?? "";
const HAS_KEY = KEY.length > 8;
const ACCENT = 0xc41e24; // Wehr-Rot
type Base = "hybrid" | "roadmap";
const BASE_LABEL: Record<Base, string> = { roadmap: "Karte", hybrid: "Satellit" };
/** Start immer mit Satellitenbild (mit Beschriftung); Umschalten gilt nur für den Besuch */
const START_BASE: Base = "hybrid";
/** Startansicht in 3D: geneigte Kamera, damit Tal und Strecke räumlich wirken */
const OVERVIEW_TILT = 50;
/** MapLibre-Zoom = Google-Zoom − 1 (512er-Kacheln) */
const GZ = 1;

function styleFor(base: Base): string | StyleSpecification {
  if (HAS_KEY) return `https://api.maptiler.com/maps/${base === "hybrid" ? "hybrid" : "streets-v2"}/style.json?key=${KEY}&language=de`;
  // Ersatz ohne Schlüssel
  if (base === "roadmap")
    return {
      version: 8,
      sources: { osm: { type: "raster", tiles: ["https://a.basemaps.cartocdn.com/rastertiles/voyager/{z}/{x}/{y}@2x.png"], tileSize: 256, maxzoom: 20, attribution: "© OpenStreetMap-Mitwirkende, © CARTO" } },
      layers: [{ id: "osm", type: "raster", source: "osm" }],
    };
  const esri = (p: string) => `https://server.arcgisonline.com/ArcGIS/rest/services/${p}/MapServer/tile/{z}/{y}/{x}`;
  return {
    version: 8,
    sources: {
      sat: { type: "raster", tiles: [esri("World_Imagery")], tileSize: 256, maxzoom: 19, attribution: "Luftbild © Esri, Maxar, Earthstar Geographics" },
      roads: { type: "raster", tiles: [esri("Reference/World_Transportation")], tileSize: 256, maxzoom: 19 },
      names: { type: "raster", tiles: [esri("Reference/World_Boundaries_and_Places")], tileSize: 256, maxzoom: 19 },
    },
    layers: [
      { id: "sat", type: "raster", source: "sat" },
      { id: "roads", type: "raster", source: "roads", paint: { "raster-opacity": 0.75 } },
      { id: "names", type: "raster", source: "names" },
    ],
  };
}

// konvexe Hülle (Monotone Chain) für das abgedunkelte Umfeld
const cross = (o: number[], a: number[], b: number[]) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]);
function hullOf(src: [number, number][]) {
  const pts = src.slice().sort((p, q) => p[0] - q[0] || p[1] - q[1]);
  const lo: [number, number][] = [], up: [number, number][] = [];
  for (const p of pts) { while (lo.length > 1 && cross(lo[lo.length - 2], lo[lo.length - 1], p) <= 0) lo.pop(); lo.push(p); }
  for (let n = pts.length - 1; n >= 0; n--) { const p = pts[n]; while (up.length > 1 && cross(up[up.length - 2], up[up.length - 1], p) <= 0) up.pop(); up.push(p); }
  return [...lo.slice(0, -1), ...up.slice(0, -1)];
}
const RINGS = 10;

export default function BusMap({ getBus, onSelect, onStop, onLine, fokus = null, lines, points = [], stops = [], badges = [], fitKey, fitPadding, follow = null, aktiv = true, start3d = false, onBase, kamera = "drohne", className }: Props) {
  const el = useRef<HTMLDivElement>(null);
  const map = useRef<MLMap | null>(null);
  const [ready, setReady] = useState(false);
  const [styleRev, setStyleRev] = useState(0);
  const [err, setErr] = useState<string | null>(null);
  const [base, setBase] = useState<Base>(START_BASE);
  // 3D-Welt: erst laden, wenn gewählt; danach nur anhalten, damit der Wechsel sofort geht
  const [drei, setDrei] = useState(start3d && region3d.da);
  const [dreiDa, setDreiDa] = useState(drei);
  const [flachDa, setFlachDa] = useState(!drei); // flache Karte erst laden, wenn sie gebraucht wird
  const getippt = useRef(false);
  const baseRef = useRef(base);
  baseRef.current = base;
  const dreiRef = useRef(drei);
  dreiRef.current = drei || !aktiv;
  const wechsel3d = (an: boolean) => {
    setDrei(an);
    if (an) setDreiDa(true);
    else setFlachDa(true);
    onBase?.(an);
  };
  const markers = useRef<{ stops: maplibregl.Marker[]; points: maplibregl.Marker[]; badges: maplibregl.Marker[] }>({ stops: [], points: [], badges: [] });
  const busMarker = useRef<{ m: maplibregl.Marker; el: HTMLButtonElement } | null>(null);
  const latest = useRef<MapBus[]>([]);
  const linesRef = useRef(lines);
  linesRef.current = lines;
  const onSelectRef = useRef(onSelect);
  onSelectRef.current = onSelect;
  const onStopRef = useRef(onStop);
  onStopRef.current = onStop;
  const tippRef = useRef({ stops, badges, onLine });
  tippRef.current = { stops, badges, onLine };
  const followRef = useRef(follow);
  followRef.current = follow;
  const desktop = useRef(false);

  // Karte anlegen
  useEffect(() => {
    if (!el.current || !flachDa) return;
    desktop.current = window.innerWidth >= 900;
    // Worker als statische Datei (public/maplibre): der gebündelte Worker lädt im Next-Export nicht
    if (!maplibregl.getWorkerUrl().includes("/maplibre/")) maplibregl.setWorkerUrl(`${window.location.origin}/maplibre/maplibre-gl-worker.mjs`);
    let m: MLMap;
    try {
      m = new maplibregl.Map({
        container: el.current,
        style: styleFor(baseRef.current),
        center: [7.905, 47.615],
        zoom: 13,
        pitch: OVERVIEW_TILT,
        maxPitch: 70,
        attributionControl: { compact: true },
        dragRotate: true,
        pitchWithRotate: true,
        fadeDuration: 150,
      });
    } catch {
      setErr("Die Karte läuft in diesem Browser nicht. Fahrplan und Abfahrten funktionieren trotzdem.");
      return;
    }
    map.current = m;
    if (desktop.current) m.addControl(new maplibregl.NavigationControl({ showCompass: false }), "bottom-right");
    // weit herausgezoomt: Haltestellen als kleine Punkte statt H-Schilder
    const far = () => el.current?.classList.toggle(s.far, m.getZoom() < 15 - GZ);
    m.on("zoom", far);
    far();
    // nach jedem Stilwechsel eigene Ebenen neu anlegen
    m.on("style.load", () => {
      try {
        m.addLayer(createBusLayer(ACCENT, () => latest.current));
      } catch {
        /* WebGL-Probleme: Pfeil-Marker bleibt sichtbar */
      }
      setStyleRev((r) => r + 1);
    });
    // Antippen: Liniennummer oder nächstgelegene Haltestelle im Umkreis des Fingers
    const treffer = (x: number, y: number) => {
      const { stops: h, badges: b } = tippRef.current;
      const ort = (q: { lon: number; lat: number }) => m.project([q.lon, q.lat]);
      return naechstes(x, y, [
        ...b.map((q) => ({ x: ort(q).x, y: ort(q).y, r: 22, tu: () => tippRef.current.onLine?.(q.text) })),
        ...h.map((q) => ({ x: ort(q).x, y: ort(q).y, r: 32, tu: () => onStopRef.current?.(q.id) })),
      ]);
    };
    m.on("click", (e) => treffer(e.point.x, e.point.y)?.tu());
    m.on("mousemove", (e) => (m.getCanvas().style.cursor = treffer(e.point.x, e.point.y) ? "pointer" : ""));
    m.once("load", () => setReady(true));
    m.on("error", (e: unknown) => {
      const msg = String((e as { error?: Error }).error?.message ?? "");
      if (/40[13]|Forbidden|Unauthorized/i.test(msg)) setErr("Die Karte konnte nicht geladen werden (Kartenschlüssel abgelehnt).");
    });
    (el.current as unknown as { __ml: MLMap }).__ml = m; // Fehlersuche im Browser
    return () => {
      m.remove();
      map.current = null;
    };
  }, [flachDa]);

  const switchBase = (b: Base) => {
    wechsel3d(false);
    if (b === base) return;
    setBase(b);
    map.current?.setStyle(styleFor(b));
  };

  // Desktop: Fahrgebiet hervorheben – außen weich abgedunkelt, ohne Kante, Herauszoomen begrenzt.
  // Einmal berechnet (wenige Millisekunden), auf dem Handy aus.
  const area = useRef<GeoJSON.Feature[] | null>(null);
  useEffect(() => {
    const m = map.current;
    if (!ready || !m || !desktop.current || !lines.length) return;
    if (!area.current) {
      const k = Math.cos((47.6 * Math.PI) / 180);
      const net = hullOf(lines.flatMap((l) => l.coords));
      const ring = (R: number) => {
        const h = hullOf(net.flatMap(([lon, lat]) => Array.from({ length: 24 }, (_, i) => {
          const a = (i / 24) * 2 * Math.PI;
          return [lon + (Math.cos(a) * R) / k, lat + Math.sin(a) * R] as [number, number];
        })));
        return [...h, h[0]];
      };
      const outer: [number, number][] = [[6.4, 48.6], [9.4, 48.6], [9.4, 46.6], [6.4, 46.6], [6.4, 48.6]];
      area.current = Array.from({ length: RINGS }, (_, n) => {
        const t = n / (RINGS - 1);
        return { type: "Feature", properties: {}, geometry: { type: "Polygon", coordinates: [outer, ring(0.0032 + t * t * 0.016)] } };
      });
      const lats = net.map((p) => p[1]), lngs = net.map((p) => p[0]);
      m.setMaxBounds([[Math.min(...lngs) - 0.075, Math.min(...lats) - 0.05], [Math.max(...lngs) + 0.075, Math.max(...lats) + 0.05]]);
      m.setMinZoom(12.5 - GZ);
    }
    const alpha = 1 - Math.pow(1 - 0.62, 1 / RINGS);
    const before = m.getLayer("bus-3d") ? "bus-3d" : undefined;
    area.current.forEach((f, n) => {
      const id = `area-${n}`;
      if (m.getSource(id)) return;
      m.addSource(id, { type: "geojson", data: f });
      m.addLayer({ id, type: "fill", source: id, paint: { "fill-color": "#05070a", "fill-opacity": alpha, "fill-antialias": false } }, before);
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [lines, ready, styleRev]);

  // Linien fein und halbtransparent (feine helle Kante, darauf die Linienfarbe)
  useEffect(() => {
    const m = map.current;
    if (!ready || !m) return;
    const data: GeoJSON.FeatureCollection = {
      type: "FeatureCollection",
      features: lines.map((l, i) => ({
        type: "Feature",
        properties: { c: l.color, w: l.width ?? 4, o: l.opacity ?? 0.95, z: i },
        geometry: { type: "LineString", coordinates: l.coords },
      })),
    };
    const src = m.getSource("lines") as maplibregl.GeoJSONSource | undefined;
    if (src) return void src.setData(data);
    const before = m.getLayer("bus-3d") ? "bus-3d" : undefined;
    m.addSource("lines", { type: "geojson", data });
    const join: Extract<LayerSpecification, { type: "line" }>["layout"] = { "line-join": "round", "line-cap": "round", "line-sort-key": ["get", "z"] };
    m.addLayer({ id: "lines-edge", type: "line", source: "lines", layout: join, paint: { "line-color": "#ffffff", "line-opacity": ["*", ["get", "o"], 0.35], "line-width": ["+", ["get", "w"], 2] } }, before);
    m.addLayer({ id: "lines-main", type: "line", source: "lines", layout: join, paint: { "line-color": ["get", "c"], "line-opacity": ["get", "o"], "line-width": ["get", "w"] } }, before);
  }, [lines, ready, styleRev]);

  // Liniennummern
  useEffect(() => {
    const m = map.current;
    if (!ready || !m) return;
    markers.current.badges.forEach((x) => x.remove());
    markers.current.badges = badges.map((b) => {
      const d = document.createElement("div");
      d.className = s.lbadge;
      d.style.setProperty("--c", b.color);
      d.textContent = b.text;
      d.setAttribute("aria-label", `Linie ${b.text}`);
      return new maplibregl.Marker({ element: d, anchor: "center" }).setLngLat([b.lon, b.lat]).addTo(m);
    });
  }, [badges, ready]);

  // Haltestellen als H-Schilder (antippbar)
  useEffect(() => {
    const m = map.current;
    if (!ready || !m) return;
    markers.current.stops.forEach((x) => x.remove());
    markers.current.stops = stops.map((st) => {
      const d = document.createElement("div");
      d.className = `${s.hsign} ${st.mine ? s.mine : ""}`;
      d.textContent = "H";
      d.style.zIndex = st.mine ? "3" : "1";
      return new maplibregl.Marker({ element: d, anchor: "center" }).setLngLat([st.lon, st.lat]).addTo(m);
    });
  }, [stops, ready]);

  // Beschriftungen (Ihre Haltestelle, nächster Halt)
  useEffect(() => {
    const m = map.current;
    if (!ready || !m) return;
    markers.current.points.forEach((x) => x.remove());
    markers.current.points = points.map((p) => {
      const d = document.createElement("div");
      d.className = `${s.label} ${s.glabel}`;
      d.textContent = p.label;
      d.style.zIndex = "4";
      return new maplibregl.Marker({ element: d, anchor: "left", offset: [26, 0] }).setLngLat([p.lon, p.lat]).addTo(m);
    });
  }, [points, ready]);

  // Auf Inhalte zoomen: erst flach einpassen, dann in 3D neigen und um die Streckenmitte näher heran
  useEffect(() => {
    const m = map.current;
    if (!ready || !m || !fitKey || followRef.current || drei) return;
    if (fokus) {
      const p = fitPadding ?? { top: 60, bottom: 60, left: 60, right: 60 };
      m.easeTo({ center: [fokus.lon, fokus.lat], zoom: 16, pitch: OVERVIEW_TILT, bearing: 0, offset: [(p.left - p.right) / 2, (p.top - p.bottom) / 2], duration: 1100 });
      return;
    }
    const all = [...linesRef.current.flatMap((l) => l.coords), ...points.map((p) => [p.lon, p.lat] as [number, number])];
    if (!all.length) return;
    const b = new maplibregl.LngLatBounds(all[0], all[0]);
    all.forEach((c) => b.extend(c));
    const W = el.current!.clientWidth, H = el.current!.clientHeight;
    let pad = fitPadding ?? { top: 60, bottom: 60, left: 60, right: 60 };
    if (pad.left + pad.right > W * 0.8 || pad.top + pad.bottom > H * 0.85) pad = { top: 60, bottom: Math.round(H * 0.45), left: 24, right: 24 };
    const cam = m.cameraForBounds(b, { padding: pad, bearing: 0, pitch: 0 });
    if (!cam?.center || cam.zoom == null) return;
    const dz = W < 900 ? 0.8 : 0.85, k = 1 / 2 ** dz;
    const c = maplibregl.LngLat.convert(cam.center), p = b.getCenter();
    const center: [number, number] = [p.lng + (c.lng - p.lng) * k, p.lat + (c.lat - p.lat) * k];
    m.easeTo({ center, zoom: cam.zoom + dz, pitch: OVERVIEW_TILT, bearing: 0, duration: 900 });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [fitKey, ready, drei]);

  // Mitfahr-Kamera aus → zurück in die Übersicht
  const camOn = Boolean(follow);
  const camWas = useRef(false);
  useEffect(() => {
    if (!camOn && camWas.current) map.current?.easeTo({ pitch: OVERVIEW_TILT, bearing: 0, duration: 800 });
    camWas.current = camOn;
  }, [camOn]);

  // Bus: Position jedes Frame, Kamera alle 700 ms weich nachführen
  useEffect(() => {
    const m = map.current;
    if (!ready || !m) return;
    let raf = 0;
    let lastCam = 0;
    const loop = (ts: number) => {
      raf = requestAnimationFrame(loop);
      if (dreiRef.current) return; // 3D-Welt ist vorn: Karte ruht
      const vs = getBus();
      latest.current = vs;
      const v = vs[0];
      if (!v && busMarker.current) {
        busMarker.current.m.remove();
        busMarker.current = null;
        m.triggerRepaint();
      }
      if (v) {
        if (!busMarker.current) {
          const d = document.createElement("button");
          d.type = "button";
          d.className = s.veh;
          d.setAttribute("aria-label", "Bürgerbus antippen");
          d.dataset.three = m.getLayer("bus-3d") ? "1" : "0";
          d.style.zIndex = "5";
          d.innerHTML = `<span class="${s.dot}"><svg viewBox="0 0 24 24" class="${s.arrow}"><path d="M12 3 19 20 12 16 5 20Z"/></svg></span><span class="${s.tag}"></span>`;
          d.addEventListener("click", (ev) => {
            ev.stopPropagation();
            onSelectRef.current?.(v.id);
          });
          busMarker.current = { m: new maplibregl.Marker({ element: d, anchor: "center" }).setLngLat([v.lon, v.lat]).addTo(m), el: d };
        }
        const { m: mk, el: e } = busMarker.current;
        mk.setLngLat([v.lon, v.lat]);
        e.style.setProperty("--c", v.color);
        e.style.setProperty("--rot", `${v.course - m.getBearing()}deg`);
        const tag = e.lastElementChild as HTMLSpanElement;
        if (tag.textContent !== v.label) tag.textContent = v.label;
        m.triggerRepaint(); // 3D-Bus mitzeichnen
        const cam = followRef.current;
        if (cam && ts - lastCam > 700) {
          lastCam = ts;
          const cur = m.getBearing();
          const diff = ((((v.course - cur) % 360) + 540) % 360) - 180;
          const heading = v.moving ? cur + Math.max(-25, Math.min(25, diff * 0.6)) : cur;
          const zoom = cam.zoom - GZ;
          const dx = cam.dx ?? 0;
          const mpp = (40075016.686 * Math.cos((v.lat * Math.PI) / 180)) / (512 * 2 ** zoom);
          const h = ((heading + 90) * Math.PI) / 180;
          const back = (((cam.dy ?? 0) * mpp) / Math.cos((cam.tilt * Math.PI) / 180)) * 0.75;
          const f = (heading * Math.PI) / 180;
          const dN = (-dx * mpp * Math.cos(h) - back * Math.cos(f)) / 111320;
          const dE = (-dx * mpp * Math.sin(h) - back * Math.sin(f)) / (111320 * Math.cos((v.lat * Math.PI) / 180));
          m.easeTo({ center: [v.lon + dE, v.lat + dN], zoom, pitch: cam.tilt, bearing: heading, duration: 700, easing: (t) => t });
        }
      }
    };
    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
  }, [getBus, ready]);

  return (
    <div className={`${s.wrap} ${className ?? ""}`} {...(aktiv ? {} : { inert: true })}>
      <div className={drei ? s.ruht : undefined}>
        <div ref={el} className={s.map} />
      </div>
      {dreiDa && (
        <Region3D
          aktiv={drei && aktiv}
          getBus={getBus}
          onSelect={onSelect}
          onStop={onStop}
          onLine={onLine}
          fokus={fokus}
          onZurueck={() => wechsel3d(false)}
          lines={lines}
          points={points}
          stops={stops}
          badges={badges}
          fitKey={fitKey}
          fitPadding={fitPadding}
          follow={follow}
          kamera={kamera}
          accent={ACCENT}
          automatisch={start3d && !getippt.current}
        />
      )}
      {err && !drei && <div className={s.nokey}>{err}</div>}
      <div className={s.controls} data-chrome="map">
        <div className={s.seg} role="group" aria-label="Kartenansicht">
          {(Object.keys(BASE_LABEL) as Base[]).map((b) => (
            <button key={b} type="button" className={b === base && !drei ? s.on : ""} onClick={() => switchBase(b)} aria-pressed={b === base && !drei}>
              {BASE_LABEL[b]}
            </button>
          ))}
          {region3d.da && (
            <button type="button" className={drei ? s.on : ""} onClick={() => {
                getippt.current = true;
                wechsel3d(true);
              }} aria-pressed={drei}>
              3D
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
