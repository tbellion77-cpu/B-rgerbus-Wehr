"use client";

// 3D-Ansicht: Wehr, Öflingen und Brennet als räumliches Modell mit echtem Wetter (DWD) und dem Bürgerbus.
// Lädt das statische Modul aus public/region3d erst, wenn die Ansicht gewählt wird.
import { useEffect, useRef, useState } from "react";
import type { Vector3 } from "three";
import type { MapBadge, MapBus, MapLine, MapPoint, MapStop } from "./BusMap";
import type { Region, RegionModul } from "./welt3d";
import { busModel } from "./BusModel";
import m from "./BusMap.module.css";
import s from "./Region3D.module.css";

type Pad = { top: number; bottom: number; left: number; right: number };
interface Props {
  aktiv: boolean;
  getBus: () => MapBus[];
  onSelect?: (id: string) => void;
  onStop?: (id: string) => void;
  onZurueck: () => void;
  lines: MapLine[];
  points: MapPoint[];
  stops: MapStop[];
  badges: MapBadge[];
  fitKey?: string;
  fitPadding?: Pad;
  follow?: { dx?: number; dy?: number } | null;
  accent: number;
}
const RAND: Pad = { top: 60, bottom: 60, left: 60, right: 60 };
const MODUL = "/region3d/js/region.js";

/** Ein Schild über der Karte: Ort im Modell, Höhe über Boden und ob das Gelände es verdeckt */
interface Schild {
  el: HTMLElement;
  x: number;
  y: number;
  z: number;
  zu: boolean;
}

export default function Region3D({ aktiv, getBus, onSelect, onStop, onZurueck, lines, points, stops, badges, fitKey, fitPadding, follow = null, accent }: Props) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const ebene = useRef<HTMLDivElement>(null);
  const busEl = useRef<HTMLButtonElement>(null);
  const region = useRef<Region | null>(null);
  const schilder = useRef<Schild[]>([]);
  const [bereit, setBereit] = useState(false);
  const [sichtbar, setSichtbar] = useState(false); // erstes fertiges Bild ist da
  const [laden, setLaden] = useState(0.03);
  const [fehler, setFehler] = useState(false);
  const [tag, setTag] = useState(false);
  const [wetter, setWetter] = useState<{ grad: string; lage: string; wind: string; quelle: string; dunkel: boolean } | null>(null);
  const ref = useRef({ getBus, onSelect, onStop, follow, accent });
  ref.current = { getBus, onSelect, onStop, follow, accent };

  useEffect(() => {
    let r: Region | null = null, weg = false;
    (async () => {
      const mod = (await import(/* webpackIgnore: true */ /* turbopackIgnore: true */ MODUL)) as RegionModul;
      if (weg || !canvas.current) return;
      r = new mod.Region(canvas.current, { melde: (_n, f) => !weg && setLaden(f) });
      await r.start();
      if (weg) return;
      region.current = r;
      (canvas.current as unknown as { __region: Region }).__region = r; // Fehlersuche im Browser
      setBereit(true);
    })().catch((e) => {
      console.error("3D-Ansicht", e);
      if (!weg) setFehler(true);
    });
    return () => {
      weg = true;
      region.current = null;
      r?.ende();
    };
  }, []);

  useEffect(() => {
    if (bereit) region.current?.pause(!aktiv);
  }, [aktiv, bereit]);

  useEffect(() => {
    if (bereit) region.current?.linien.setze(lines);
  }, [lines, bereit]);

  // Haltestellen, Liniennummern und Beschriftungen
  useEffect(() => {
    const r = region.current, e = ebene.current;
    if (!bereit || !r || !e) return;
    const neu: Schild[] = [];
    const setze = (el: HTMLElement, lon: number, lat: number, hoch: number, ebeneZ: number) => {
      const [x, z] = r.lokal(lat, lon);
      el.classList.add(s.schild);
      el.style.zIndex = String(ebeneZ);
      el.style.visibility = "hidden"; // bis zur ersten Platzierung
      e.append(el);
      neu.push({ el, x, y: r.boden(x, z) + hoch, z, zu: false });
    };
    const kasten = (klasse: string, text: string) => {
      const d = document.createElement("div"), i = document.createElement("span");
      i.className = klasse;
      i.textContent = text;
      d.append(i);
      return [d, i] as const;
    };
    for (const b of badges) {
      const [d, i] = kasten(m.lbadge, b.text);
      i.style.setProperty("--c", b.color);
      setze(d, b.lon, b.lat, 16, 2);
    }
    for (const st of stops) {
      const [d, i] = kasten(`${m.hsign} ${st.mine ? m.mine : ""}`, "H");
      i.addEventListener("click", () => ref.current.onStop?.(st.id));
      setze(d, st.lon, st.lat, 5, st.mine ? 3 : 1);
    }
    for (const p of points) {
      const [d] = kasten(m.label, p.label);
      d.classList.add(s.neben);
      setze(d, p.lon, p.lat, 5, 4);
    }
    schilder.current = neu;
    return () => neu.forEach((n) => n.el.remove());
  }, [stops, badges, points, bereit]);

  // Bus und Schilder jedes Bild nachführen, Wetteranzeige einmal je Sekunde
  useEffect(() => {
    const r = region.current;
    if (!bereit || !r) return;
    const v = r.kam.position.clone() as Vector3;
    let bild = 0, zuletzt = 0;
    const verdeckt = (a: Schild) => {
      const k = r.kam.position;
      for (let i = 1; i < 12; i++) {
        const t = i / 13, x = k.x + (a.x - k.x) * t, z = k.z + (a.z - k.z) * t;
        if (Math.abs(x) < 4000 && Math.abs(z) < 7000 && r.boden(x, z) > k.y + (a.y - k.y) * t + 4) return true;
      }
      return false;
    };
    r.beiBild = () => {
      const c = canvas.current;
      if (!c) return;
      const W = c.clientWidth, H = c.clientHeight;
      const lege = (el: HTMLElement, x: number, y: number, z: number, zu: boolean) => {
        r.projiziere(x, y, z, v);
        const da = v.z < 1 && Math.abs(v.x) < 1.1 && Math.abs(v.y) < 1.1 && !zu;
        el.style.visibility = da ? "visible" : "hidden";
        if (!da) return;
        el.style.transform = `translate(${((v.x + 1) / 2) * W}px,${((1 - v.y) / 2) * H}px)`;
        el.classList.toggle(s.links, ((1 - v.x) / 2) * W < 300 && v.x > 0); // am rechten Rand nach links klappen
      };
      const b = ref.current.getBus()[0];
      r.fahrzeuge(b ? [{ id: "bus", lat: b.lat, lon: b.lon, kurs: b.course, modell: (T) => busModel(ref.current.accent, T) }] : []);
      const e = busEl.current;
      if (e) {
        if (b) {
          const [x, z] = r.lokal(b.lat, b.lon);
          const t = e.lastElementChild as HTMLElement;
          if (t.textContent !== b.label) t.textContent = b.label;
          lege(e, x, r.boden(x, z) + 3, z, false);
        } else e.style.visibility = "hidden";
      }
      bild++;
      if (bild === 3) setSichtbar(true);
      schilder.current.forEach((a, i) => {
        if ((bild + i) % 15 === 0) a.zu = verdeckt(a);
        lege(a.el, a.x, a.y, a.z, a.zu);
      });
      ebene.current?.classList.toggle(m.far, r.steuer.i.d > 2200);
      if (performance.now() - zuletzt > 1000 && r.w) {
        zuletzt = performance.now();
        const st = r.wetter.messung?.temp, w = r.w;
        const n = {
          grad: `${Math.round(w.temp)}°`,
          lage: r.lageText(),
          wind: `Wind ${Math.round(w.wind)} km/h`,
          quelle: r.wetter.fehler ? "Wetter derzeit nicht abrufbar, Beispielwetter" : w.quelle === "Messung" && st ? `Gemessen in ${st.station} (DWD)` : "Vorhersage des DWD",
          dunkel: r.nacht > 0.3 || r.tageslicht,
        };
        setWetter((o) => (o && JSON.stringify(o) === JSON.stringify(n) ? o : n));
      }
    };
    return () => {
      r.beiBild = undefined;
    };
  }, [bereit]);

  // Bildausschnitt: Bedienfelder freihalten, Strecke einpassen oder dem Bus folgen
  const dx = follow?.dx ?? 0, dy = follow?.dy ?? 0, folgt = Boolean(follow);
  const inhalt = useRef({ lines, points, fitPadding });
  inhalt.current = { lines, points, fitPadding };
  useEffect(() => {
    const r = region.current;
    if (!bereit || !aktiv || !r) return;
    if (folgt) {
      r.versatz({ top: 0, right: 0, left: 2 * dx, bottom: 2 * dy });
      r.steuer.frei = null;
      r.folgt = "bus";
      r.steuer.z.d = 95;
      r.steuer.z.neig = 27;
      return () => {
        r.folgt = null;
      };
    }
    const { lines: l, points: p, fitPadding: q } = inhalt.current, W = canvas.current!.clientWidth, H = canvas.current!.clientHeight;
    let pad = q ?? RAND;
    if (pad.left + pad.right > W * 0.8 || pad.top + pad.bottom > H * 0.85) pad = { top: 60, bottom: Math.round(H * 0.45), left: 24, right: 24 };
    pad = { ...pad, top: Math.min(pad.top, 80), bottom: pad.bottom > 200 ? pad.bottom : 50 };
    r.versatz(pad);
    r.fasse([...l.flatMap((x) => x.coords), ...p.map((x) => [x.lon, x.lat] as [number, number])], { neigung: 40 });
  }, [fitKey, folgt, dx, dy, bereit, aktiv]);

  const zoome = (f: number) => {
    region.current?.steuer.wach();
    region.current?.steuer.zoom(f);
  };
  const tageslicht = () => {
    const r = region.current;
    if (!r) return;
    r.tageslicht = !r.tageslicht;
    setTag(r.tageslicht);
  };

  return (
    <div className={`${s.wrap} ${aktiv ? "" : s.aus}`} aria-hidden={!aktiv}>
      <canvas ref={canvas} className={s.bild} tabIndex={aktiv ? 0 : -1} aria-label="3D-Karte von Wehr. Ziehen verschiebt, zwei Finger drehen und zoomen." />
      <div ref={ebene} className={`${s.ebene} ${m.map}`}>
        <button ref={busEl} type="button" className={s.schild} style={{ zIndex: 5, visibility: "hidden" }} aria-label="Bürgerbus antippen" onClick={() => ref.current.onSelect?.("bus")}>
          <span className={s.busschild} />
        </button>
      </div>
      {sichtbar && wetter && (
        <div className={s.wetter}>
          <b>{wetter.grad}</b>
          <span>
            <strong>{wetter.lage}</strong>
            <small>{wetter.wind}</small>
            <small className={s.quelle}>{wetter.quelle}</small>
          </span>
          {wetter.dunkel && (
            <button type="button" onClick={tageslicht} aria-pressed={tag}>
              {tag ? "Echte Uhrzeit" : "Heller zeigen"}
            </button>
          )}
        </div>
      )}
      {sichtbar && (
        <div className={s.zoom} role="group" aria-label="Zoom">
          <button type="button" onClick={() => zoome(0.6)} aria-label="Näher heran">
            +
          </button>
          <button type="button" onClick={() => zoome(1.65)} aria-label="Weiter weg">
            −
          </button>
        </div>
      )}
      {sichtbar && (
        <details className={s.quellen}>
          <summary>Quellen</summary>
          <p>
            Gelände, Gebäude, Luftbild: LGL, www.lgl-bw.de, dl-de/by-2-0, bearbeitet. Schweiz: © swisstopo. Straßen, Gewässer, Namen: © OpenStreetMap-Mitwirkende (ODbL). Fernrelief: Terrain
            Tiles (Mapzen, u. a. SRTM, EU-DEM). Wetter: Deutscher Wetterdienst über Bright Sky. Fenster, Türen, Balkone und Farben der Häuser sind nachempfunden.
          </p>
        </details>
      )}
      {!sichtbar && !fehler && (
        <div className={s.laden} role="status">
          <p>3D-Karte wird geladen</p>
          <i>
            <b style={{ width: `${Math.round(laden * 100)}%` }} />
          </i>
          <small>Lädt etwa 25 bis 60 MB, am besten im WLAN.</small>
        </div>
      )}
      {fehler && (
        <div className={s.laden} role="alert">
          <p>Die 3D-Karte läuft auf diesem Gerät leider nicht.</p>
          <button type="button" className="btn btn-signal" onClick={onZurueck}>
            Zurück zur Satellitenkarte
          </button>
        </div>
      )}
    </div>
  );
}
