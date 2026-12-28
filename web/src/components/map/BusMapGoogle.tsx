"use client";

// RESERVE (nicht eingebunden): Google-Maps-Fassung; aktiv ist BusMap.tsx mit MapTiler/MapLibre.
// Karte des BürgerBus auf Google Maps (Vektorkarte: Neigung und Drehung), Satellit mit Beschriftung oder Straßenkarte.
// 3D-Bus über WebGLOverlayView (three.js), Haltestellen als H-Schilder, Mitfahr-Kamera.
// Schlüssel: NEXT_PUBLIC_GOOGLE_MAPS_KEY (nur in .env.local bzw. beim Hoster, nie im Repo; in der Google Cloud
// auf die eigenen Domains beschränken). Eigene Karten-ID: NEXT_PUBLIC_GOOGLE_MAP_ID (sonst Google-Demo-ID).
/* eslint-disable @typescript-eslint/no-explicit-any */
import { useEffect, useRef, useState } from "react";
import { importLibrary, setOptions } from "@googlemaps/js-api-loader";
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
  lines: MapLine[];
  points?: MapPoint[];
  stops?: MapStop[];
  badges?: MapBadge[];
  /** ändert sich → auf Linien/Punkte zoomen */
  fitKey?: string;
  fitPadding?: Pad;
  /** Mitfahr-Kamera: folgt dem Bus geneigt und in Fahrtrichtung */
  /** dx: Bus um so viele Pixel rechts der Kartenmitte zeigen (Platz für das Seitenpanel) */
  follow?: { tilt: number; zoom: number; dx?: number; dy?: number } | null;
  className?: string;
}

const KEY = process.env.NEXT_PUBLIC_GOOGLE_MAPS_KEY ?? "";
const MAP_ID = process.env.NEXT_PUBLIC_GOOGLE_MAP_ID || "DEMO_MAP_ID";
const ACCENT = 0xc41e24; // Wehr-Rot
type Base = "hybrid" | "roadmap";
const BASE_LABEL: Record<Base, string> = { roadmap: "Karte", hybrid: "Satellit" };

let configured = false;
function loadMaps() {
  if (!configured) {
    setOptions({ key: KEY, v: "weekly", language: "de", region: "DE" });
    configured = true;
  }
  return Promise.all([importLibrary("maps"), importLibrary("marker"), importLibrary("core")]) as Promise<any[]>;
}
/** Start immer mit Satellitenbild (mit Beschriftung); Umschalten gilt nur für den Besuch */
const START_BASE: Base = "hybrid";
/** Startansicht in 3D: geneigte Kamera, damit Tal und Strecke räumlich wirken */
const OVERVIEW_TILT = 50;

/** 3D-Bus als WebGL-Ebene über der Google-Karte */
function createBusOverlay(g: any, getLatest: () => MapBus[], onReady: () => void) {
  const overlay = new g.maps.WebGLOverlayView();
  let THREE: typeof import("three") | null = null;
  let mod: typeof import("./BusModel") | null = null;
  let scene: any, camera: any, renderer: any;
  const roots = new Map<string, any>();
  let map: any;
  Promise.all([import("three"), import("./BusModel")]).then(([t, m]) => {
    THREE = t;
    mod = m;
    overlay.requestRedraw();
  });
  overlay.onAdd = () => {};
  overlay.onContextRestored = ({ gl }: { gl: WebGL2RenderingContext }) => {
    if (!THREE) return void setTimeout(() => overlay.onContextRestored({ gl }), 200);
    scene = new THREE.Scene();
    camera = new THREE.PerspectiveCamera();
    scene.add(new THREE.HemisphereLight(0xffffff, 0x2a2a2e, 2.3));
    const sun = new THREE.DirectionalLight(0xffffff, 2.1);
    sun.position.set(-0.6, 0.4, 1); // Kartenraum: z = oben
    scene.add(sun);
    renderer = new THREE.WebGLRenderer({ canvas: gl.canvas as HTMLCanvasElement, context: gl, ...gl.getContextAttributes() });
    renderer.autoClear = false;
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    onReady();
  };
  overlay.onDraw = ({ transformer }: { gl: WebGL2RenderingContext; transformer: any }) => {
    if (!THREE || !mod || !renderer) return void overlay.requestRedraw();
    map = map ?? overlay.getMap();
    const vs = getLatest();
    const zoom = map?.getZoom?.() ?? 15;
    for (const [id, r] of roots)
      if (!vs.some((v) => v.id === id)) {
        scene.remove(r);
        roots.delete(id);
      }
    // ein Bus: Kamera am Bus verankern (Meter-Koordinaten x = Ost, y = Nord, z = oben)
    const v = vs[0];
    if (v) {
      let r = roots.get(v.id);
      if (!r) {
        r = new THREE.Group();
        const inner = mod.busModel(ACCENT);
        inner.rotation.x = Math.PI / 2; // Modell-Y (oben) → z
        r.add(inner);
        r.traverse((o: any) => (o.frustumCulled = false));
        scene.add(r);
        roots.set(v.id, r);
      }
      const mpp = (156543.03 * Math.cos((v.lat * Math.PI) / 180)) / 2 ** zoom;
      const k = Math.max(1, (mod.MIN_PX * mpp) / mod.LEN);
      r.scale.setScalar(k);
      r.rotation.z = Math.PI - (v.course * Math.PI) / 180;
      camera.projectionMatrix.fromArray(transformer.fromLatLngAltitude({ lat: v.lat, lng: v.lon, altitude: 0 }));
      renderer.render(scene, camera);
      renderer.resetState();
    }
    overlay.requestRedraw(); // dauerhaft zeichnen, solange die Karte offen ist
  };
  return overlay;
}

export default function BusMap({ getBus, onSelect, onStop, lines, points = [], stops = [], badges = [], fitKey, fitPadding, follow = null, className }: Props) {
  const el = useRef<HTMLDivElement>(null);
  const map = useRef<any>(null);
  const lib = useRef<any>(null);
  const [ready, setReady] = useState(false);
  const [err, setErr] = useState<string | null>(KEY ? null : "Google-Kartenschlüssel fehlt (NEXT_PUBLIC_GOOGLE_MAPS_KEY in web/.env.local).");
  const [base, setBase] = useState<Base>(START_BASE);
  const polys = useRef<any[]>([]);
  const stopMarkers = useRef<any[]>([]);
  const pointMarkers = useRef<any[]>([]);
  const badgeMarkers = useRef<any[]>([]);
  const busMarker = useRef<{ m: any; el: HTMLButtonElement } | null>(null);
  const latest = useRef<MapBus[]>([]);
  const has3d = useRef(false);
  const linesRef = useRef(lines);
  linesRef.current = lines;
  const onSelectRef = useRef(onSelect);
  onSelectRef.current = onSelect;
  const onStopRef = useRef(onStop);
  onStopRef.current = onStop;
  const followRef = useRef(follow);
  followRef.current = follow;

  // Karte anlegen
  useEffect(() => {
    if (!KEY || !el.current) return;
    let alive = true;
    (window as any).gm_authFailure = () => setErr("Google hat den Kartenschlüssel abgelehnt (Maps JavaScript API nicht freigeschaltet oder Domain nicht erlaubt).");
    loadMaps()
      .then(([maps, marker, core]) => {
        if (!alive || !el.current) return;
        const b = START_BASE;
        const m = new maps.Map(el.current, {
          center: { lat: 47.615, lng: 7.905 },
          zoom: 14,
          mapId: MAP_ID,
          renderingType: "VECTOR",
          mapTypeId: b,
          tiltInteractionEnabled: true,
          headingInteractionEnabled: true,
          disableDefaultUI: true,
          zoomControl: window.innerWidth >= 900, // Handy: Zwei-Finger-Zoom, Knöpfe lägen unter dem Info-Fenster
          gestureHandling: "greedy",
          clickableIcons: false,
        });
        map.current = m;
        // weit herausgezoomt: Haltestellen als kleine Punkte statt H-Schilder
        const far = () => el.current?.classList.toggle(s.far, (m.getZoom() ?? 14) < 15);
        m.addListener("zoom_changed", far);
        far();
        lib.current = { ...maps, ...marker, ...core, maps: (window as any).google.maps };
        (el.current as any).__gm = m; // Fehlersuche im Browser
        try {
          // 3D-Bus nur mit WebGL-Vektorkarte; sonst bleibt der Pfeil-Marker sichtbar
          const ov = createBusOverlay((window as any).google, () => latest.current, () => (has3d.current = true));
          ov.setMap(m);
        } catch {
          has3d.current = false;
        }
        setReady(true);
      })
      .catch((e) => setErr(`Google Maps konnte nicht geladen werden: ${String(e?.message ?? e)}`));
    return () => {
      alive = false;
    };
  }, []);

  const switchBase = (b: Base) => {
    setBase(b);
    map.current?.setMapTypeId(b);
  };

  // Desktop: Fahrgebiet hervorheben – außen weich abgedunkelt, ohne Kante, Herauszoomen begrenzt.
  // Einmalig berechnet (wenige Millisekunden), auf dem Handy aus.
  const areaDone = useRef(false);
  useEffect(() => {
    if (!ready || !lines.length || areaDone.current || window.innerWidth < 900) return;
    areaDone.current = true;
    const { Polygon } = lib.current.maps;
    const m = map.current;
    const k = Math.cos((47.6 * Math.PI) / 180);
    const cross = (o: number[], a: number[], b: number[]) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]);
    const hullOf = (src: [number, number][]) => {
      const pts = src.slice().sort((p, q) => p[0] - q[0] || p[1] - q[1]);
      const lo: [number, number][] = [], up: [number, number][] = [];
      for (const p of pts) { while (lo.length > 1 && cross(lo[lo.length - 2], lo[lo.length - 1], p) <= 0) lo.pop(); lo.push(p); }
      for (let n = pts.length - 1; n >= 0; n--) { const p = pts[n]; while (up.length > 1 && cross(up[up.length - 2], up[up.length - 1], p) <= 0) up.pop(); up.push(p); }
      return [...lo.slice(0, -1), ...up.slice(0, -1)];
    };
    // Hülle des Netzes einmal, danach nur deren Ecken puffern
    const net = hullOf(lines.flatMap((l) => l.coords));
    const ring = (R: number) =>
      hullOf(net.flatMap(([lon, lat]) => Array.from({ length: 24 }, (_, i) => {
        const a = (i / 24) * 2 * Math.PI;
        return [lon + (Math.cos(a) * R) / k, lat + Math.sin(a) * R] as [number, number];
      }))).map(([lng, lat]) => ({ lat, lng }));
    const outer = [{ lat: 48.6, lng: 6.4 }, { lat: 48.6, lng: 9.4 }, { lat: 46.6, lng: 9.4 }, { lat: 46.6, lng: 6.4 }];
    const lats = net.map((p) => p[1]), lngs = net.map((p) => p[0]);
    m.setOptions({
      restriction: { latLngBounds: { north: Math.max(...lats) + 0.05, south: Math.min(...lats) - 0.05, east: Math.max(...lngs) + 0.075, west: Math.min(...lngs) - 0.075 }, strictBounds: false },
      minZoom: 12.5,
    });
    const RINGS = 10, total = 0.62;
    const alpha = 1 - Math.pow(1 - total, 1 / RINGS);
    for (let n = 0; n < RINGS; n++) {
      const t = n / (RINGS - 1);
      new Polygon({ map: m, paths: [outer, ring(0.0032 + t * t * 0.016)], clickable: false, zIndex: 1, strokeWeight: 0, strokeOpacity: 0, fillColor: "#05070a", fillOpacity: alpha });
    }
  }, [lines, ready]);

  // Linien fein und halbtransparent
  useEffect(() => {
    if (!ready) return;
    const { Polyline } = lib.current;
    polys.current.forEach((p) => p.setMap(null));
    polys.current = lines.flatMap((l, i) => {
      const path = l.coords.map(([lon, lat]) => ({ lat, lng: lon }));
      const w = l.width ?? 4;
      const o = l.opacity ?? 0.95;
      const z = 2 + i * 3;
      return [
        // feine helle Kante, darauf die Linienfarbe halbtransparent: Straße und Bus bleiben sichtbar
        new Polyline({ map: map.current, path, strokeColor: "#ffffff", strokeOpacity: o * 0.35, strokeWeight: w + 2, zIndex: z + 1, clickable: false }),
        new Polyline({ map: map.current, path, strokeColor: l.color, strokeOpacity: o, strokeWeight: w, zIndex: z + 2, clickable: false }),
      ];
    });
  }, [lines, ready]);

  // Liniennummern
  useEffect(() => {
    if (!ready) return;
    const { AdvancedMarkerElement } = lib.current;
    badgeMarkers.current.forEach((m) => (m.map = null));
    badgeMarkers.current = badges.map((b) => {
      const d = document.createElement("div");
      d.className = s.lbadge;
      d.style.setProperty("--c", b.color);
      d.textContent = b.text;
      d.setAttribute("aria-label", `Linie ${b.text}`);
      return new AdvancedMarkerElement({ map: map.current, position: { lat: b.lat, lng: b.lon }, content: d, zIndex: 15 });
    });
  }, [badges, ready]);

  // Haltestellen als H-Schilder (antippbar)
  useEffect(() => {
    if (!ready) return;
    const { AdvancedMarkerElement } = lib.current;
    stopMarkers.current.forEach((m) => (m.map = null));
    stopMarkers.current = stops.map((st) => {
      const d = document.createElement("div");
      d.className = `${s.hsign} ${st.mine ? s.mine : ""}`;
      d.textContent = "H";
      const m = new AdvancedMarkerElement({ map: map.current, position: { lat: st.lat, lng: st.lon }, content: d, zIndex: st.mine ? 20 : 10, gmpClickable: true });
      m.addEventListener("gmp-click", () => onStopRef.current?.(st.id));
      return m;
    });
  }, [stops, ready]);

  // Beschriftungen (Ihre Haltestelle, nächster Halt)
  useEffect(() => {
    if (!ready) return;
    const { AdvancedMarkerElement } = lib.current;
    pointMarkers.current.forEach((m) => (m.map = null));
    pointMarkers.current = points.map((p) => {
      const d = document.createElement("div");
      d.className = `${s.label} ${s.glabel}`;
      d.textContent = p.label;
      return new AdvancedMarkerElement({ map: map.current, position: { lat: p.lat, lng: p.lon }, content: d, zIndex: 30 });
    });
  }, [points, ready]);

  // Auf Inhalte zoomen
  useEffect(() => {
    const m = map.current;
    if (!ready || !m || !fitKey || followRef.current) return;
    const all = [...linesRef.current.flatMap((l) => l.coords), ...points.map((p) => [p.lon, p.lat] as [number, number])];
    if (!all.length) return;
    const b = new lib.current.LatLngBounds();
    all.forEach(([lon, lat]) => b.extend({ lat, lng: lon }));
    const W = el.current!.clientWidth, H = el.current!.clientHeight;
    let pad = fitPadding ?? { top: 60, bottom: 60, left: 60, right: 60 };
    if (pad.left + pad.right > W * 0.8 || pad.top + pad.bottom > H * 0.85) pad = { top: 60, bottom: Math.round(H * 0.45), left: 24, right: 24 };
    m.moveCamera({ tilt: 0, heading: 0 });
    m.fitBounds(b, pad);
    // danach in 3D neigen und näher heran (die Neigung staucht den hinteren Teil).
    // Gezoomt wird um die Mitte der Strecke, damit sie im freien Kartenbereich bleibt.
    const once = m.addListener("idle", () => {
      once.remove();
      const dz = W < 900 ? 0.8 : 0.85, k = 1 / 2 ** dz;
      const c = m.getCenter(), p = b.getCenter();
      const center = { lat: p.lat() + (c.lat() - p.lat()) * k, lng: p.lng() + (c.lng() - p.lng()) * k };
      m.moveCamera({ center, tilt: OVERVIEW_TILT, zoom: (m.getZoom() ?? 14) + dz });
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [fitKey, ready]);

  // Mitfahr-Kamera aus → zurück in die Draufsicht
  const camOn = Boolean(follow);
  const camWas = useRef(false);
  useEffect(() => {
    if (!camOn && camWas.current) map.current?.moveCamera({ tilt: OVERVIEW_TILT, heading: 0 });
    camWas.current = camOn;
  }, [camOn]);

  // Bus: Position jedes Frame, Kamera höchstens alle 700 ms nachführen (sonst lädt Google keine Kacheln nach)
  useEffect(() => {
    if (!ready) return;
    let raf = 0;
    let lastCam = 0;
    const { AdvancedMarkerElement } = lib.current;
    const loop = (ts: number) => {
      const m = map.current;
      const vs = getBus();
      latest.current = vs;
      const v = vs[0];
      if (!v && busMarker.current) {
        busMarker.current.m.map = null;
        busMarker.current = null;
      }
      if (v) {
        if (!busMarker.current) {
          const d = document.createElement("button");
          d.type = "button";
          d.className = `${s.veh} ${s.gveh}`;
          d.setAttribute("aria-label", "Bürgerbus antippen");
          d.innerHTML = `<span class="${s.dot}"><svg viewBox="0 0 24 24" class="${s.arrow}"><path d="M12 3 19 20 12 16 5 20Z"/></svg></span><span class="${s.tag}"></span>`;
          d.addEventListener("click", (ev) => {
            ev.stopPropagation();
            onSelectRef.current?.(v.id);
          });
          busMarker.current = { m: new AdvancedMarkerElement({ map: m, position: { lat: v.lat, lng: v.lon }, content: d, zIndex: 50 }), el: d };
        }
        const { m: mk, el: e } = busMarker.current;
        mk.position = { lat: v.lat, lng: v.lon };
        e.dataset.three = has3d.current ? "1" : "0";
        e.style.setProperty("--c", v.color);
        e.style.setProperty("--rot", `${v.course - (m.getHeading?.() ?? 0)}deg`);
        const tag = e.lastElementChild as HTMLSpanElement;
        if (tag.textContent !== v.label) tag.textContent = v.label;
        const cam = followRef.current;
        if (cam && ts - lastCam > 700) {
          lastCam = ts;
          // sanft in Fahrtrichtung drehen (höchstens 25° je Schritt)
          const cur = m.getHeading?.() ?? 0;
          const diff = ((((v.course - cur) % 360) + 540) % 360) - 180;
          const heading = v.moving ? cur + Math.max(-25, Math.min(25, diff * 0.6)) : cur;
          // Kamera so versetzen, dass der Bus im freien Kartenbereich neben dem Panel steht
          const dx = cam.dx ?? 0;
          const mpp = (156543.03 * Math.cos((v.lat * Math.PI) / 180)) / 2 ** cam.zoom; // Meter je Pixel
          const h = ((heading + 90) * Math.PI) / 180; // Bildschirm-rechts in Weltrichtung
          // dy: Bus so viele Pixel über der Mitte zeigen (Platz für das Info-Fenster); Neigung streckt die Tiefe
          const back = ((cam.dy ?? 0) * mpp) / Math.cos((cam.tilt * Math.PI) / 180) * 0.75;
          const f = (heading * Math.PI) / 180; // Blickrichtung
          const dN = (-dx * mpp * Math.cos(h) - back * Math.cos(f)) / 111320;
          const dE = (-dx * mpp * Math.sin(h) - back * Math.sin(f)) / (111320 * Math.cos((v.lat * Math.PI) / 180));
          m.moveCamera({ center: { lat: v.lat + dN, lng: v.lon + dE }, zoom: cam.zoom, tilt: cam.tilt, heading });
        }
      }
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
  }, [getBus, ready]);

  return (
    <div className={`${s.wrap} ${className ?? ""}`}>
      <div ref={el} className={s.map} />
      {err && <div className={s.nokey}>{err}</div>}
      {!err && (
        <div className={s.controls} data-chrome="map">
          <div className={s.seg} role="group" aria-label="Kartenansicht">
            {(Object.keys(BASE_LABEL) as Base[]).map((b) => (
              <button key={b} type="button" className={b === base ? s.on : ""} onClick={() => switchBase(b)} aria-pressed={b === base}>
                {BASE_LABEL[b]}
              </button>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
