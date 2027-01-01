"use client";

// 3D-Ansicht: Wehr, Öflingen und Brennet als räumliches Modell mit echtem Wetter (DWD) und dem Bürgerbus.
// Lädt das statische Modul aus public/region3d erst, wenn die Ansicht gewählt wird.
import { useEffect, useRef, useState } from "react";
import type { Vector3 } from "three";
import { naechstes, type Ziel } from "./tippen";
import type { Kamera, MapBadge, MapBus, MapLine, MapPoint, MapStop } from "./BusMap";
import type { Region, RegionFahrzeug, RegionModul, Stimmung } from "./welt3d";
import { BUS_GLB, busFertig, busModel, LEN } from "./BusModel";
import { SHAPES } from "@/lib/fahrplan";
import region3d from "@/data/region3d.json";
import m from "./BusMap.module.css";
import s from "./Region3D.module.css";

type Pad = { top: number; bottom: number; left: number; right: number };
interface Props {
  aktiv: boolean;
  getBus: () => MapBus[];
  onSelect?: (id: string) => void;
  onStop?: (id: string) => void;
  onLine?: (linie: string) => void;
  fokus?: { lon: number; lat: number } | null;
  onZurueck: () => void;
  lines: MapLine[];
  points: MapPoint[];
  stops: MapStop[];
  badges: MapBadge[];
  fitKey?: string;
  fitPadding?: Pad;
  follow?: { dx?: number; dy?: number } | null;
  kamera?: Kamera;
  accent: number;
  /** Ansicht wurde nicht angetippt, sondern ist die Startansicht */
  automatisch?: boolean;
}
const STIMMUNGEN: [Stimmung | false, string][] = [[false, "Echt"], ["sonne", "Sonne"], ["abend", "Abend"], ["regennacht", "Regennacht"]];
const RAND: Pad = { top: 60, bottom: 60, left: 60, right: 60 };
const MODUL = `/region3d/${region3d.fassung}/js/region.js`;

/** Ein Schild über der Karte: Ort im Modell, Höhe über Boden und ob das Gelände es verdeckt */
interface Schild {
  el: HTMLElement;
  x: number;
  y: number;
  z: number;
  zu: boolean;
  /** beim Antippen, mit Fangradius r */
  tu?: () => void;
  r: number;
}

export default function Region3D({ aktiv, getBus, onSelect, onStop, onLine, fokus = null, onZurueck, lines, points, stops, badges, fitKey, fitPadding, follow = null, kamera = "drohne", accent, automatisch = false }: Props) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const ebene = useRef<HTMLDivElement>(null);
  const busEl = useRef<HTMLButtonElement>(null);
  const region = useRef<Region | null>(null);
  const bus3d = useRef<RegionFahrzeug["modell"]>(undefined);
  const schilder = useRef<Schild[]>([]);
  const belegt = useRef<[number, number, number, number][]>([]); // Bus und Schilder: dort keine Straßennamen
  const [bereit, setBereit] = useState(false);
  const [sichtbar, setSichtbar] = useState(false); // erstes fertiges Bild ist da
  const [laden, setLaden] = useState(0.03);
  const [fehler, setFehler] = useState(false);
  const [versuch, setVersuch] = useState(0); // zweiter Anlauf in sparsamer Güte, wenn der Grafikspeicher nicht reicht
  // Sonne als Start; im dunklen Design echte Uhrzeit und echtes Wetter
  const [schoen, setSchoen] = useState<Stimmung | false>(() => (document.documentElement.dataset.theme !== "dark" ? "sonne" : false));
  const [wahl, setWahl] = useState(false); // Handy: Stimmungen aufgeklappt
  const [wetter, setWetter] = useState<{ grad: string; lage: string; wind: string; quelle: string } | null>(null);
  const ref = useRef({ getBus, onSelect, onStop, onLine, follow, accent, onZurueck });
  ref.current = { getBus, onSelect, onStop, onLine, follow, accent, onZurueck };

  useEffect(() => {
    let r: Region | null = null, weg = false;
    // Startansicht klappt auf diesem Gerät nicht: ohne Umweg zum Satellitenbild
    const scheitern = () => (automatisch ? ref.current.onZurueck() : setFehler(true));
    (async () => {
      const mod = (await import(/* webpackIgnore: true */ /* turbopackIgnore: true */ MODUL)) as RegionModul;
      if (weg || !canvas.current) return;
      bus3d.current = mod.Region.modell(BUS_GLB, { laenge: LEN, nach: busFertig, ersatz: (T) => busModel(ref.current.accent, T) });
      r = new mod.Region(canvas.current, { guete: versuch ? "sparsam" : null, melde: (_n, f) => !weg && setLaden(f) });
      r.beiVerlust = () => {
        if (weg) return;
        setBereit(false);
        setSichtbar(false);
        if (versuch) scheitern();
        else setVersuch(1);
      };
      r.schoen = document.documentElement.dataset.theme !== "dark" ? "sonne" : false;
      await r.start();
      if (weg) return;
      region.current = r;
      (canvas.current as unknown as { __region: Region }).__region = r; // Fehlersuche im Browser
      r.verkehr.minPx = 40; // Bus bleibt auch aus der Höhe gut sichtbar
      setBereit(true);
    })().catch((e) => {
      console.error("3D-Ansicht", e);
      if (weg) return;
      scheitern();
    });
    return () => {
      weg = true;
      region.current = null;
      r?.ende();
    };
  }, [versuch]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (bereit) region.current?.pause(!aktiv);
  }, [aktiv, bereit]);

  useEffect(() => {
    if (bereit && region.current) region.current.schoen = schoen;
  }, [schoen, bereit]);

  useEffect(() => {
    const r = region.current;
    if (!bereit || !r || !ebene.current) return;
    r.routen(SHAPES.map((x) => x.coords)); // Straßen mit Busverkehr heller zeichnen
    r.strassennamen(ebene.current, { klasse: s.strasse, meide: () => belegt.current }).catch(() => {});
  }, [bereit]);

  useEffect(() => {
    if (bereit) region.current?.linien.setze(lines);
  }, [lines, bereit]);

  // Haltestellen, Liniennummern und Beschriftungen
  useEffect(() => {
    const r = region.current, e = ebene.current;
    if (!bereit || !r || !e) return;
    const neu: Schild[] = [];
    const setze = (el: HTMLElement, lon: number, lat: number, hoch: number, ebeneZ: number, tu?: () => void, radius = 32) => {
      const [x, z] = r.lokal(lat, lon);
      el.classList.add(s.schild);
      el.style.zIndex = String(ebeneZ);
      el.style.visibility = "hidden"; // bis zur ersten Platzierung
      e.append(el);
      neu.push({ el, x, y: r.boden(x, z) + hoch, z, zu: false, tu, r: radius });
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
      setze(d, b.lon, b.lat, 16, 2, () => ref.current.onLine?.(b.text), 22);
    }
    for (const st of stops) {
      const [d] = kasten(`${m.hsign} ${st.mine ? m.mine : ""}`, "H");
      setze(d, st.lon, st.lat, 5, st.mine ? 3 : 1, () => ref.current.onStop?.(st.id));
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
      const voll: [number, number, number, number][] = [];
      const lege = (el: HTMLElement, x: number, y: number, z: number, zu: boolean) => {
        r.projiziere(x, y, z, v);
        const da = v.z < 1 && Math.abs(v.x) < 1.1 && Math.abs(v.y) < 1.1 && !zu;
        el.style.visibility = da ? "visible" : "hidden";
        if (!da) return;
        const px = ((v.x + 1) / 2) * W, py = ((1 - v.y) / 2) * H;
        el.style.transform = `translate(${px}px,${py}px)`;
        const br = (el.firstElementChild as HTMLElement | null)?.offsetWidth ?? 0;
        voll.push(el.classList.contains(s.neben) ? [px + (el.classList.contains(s.links) ? -1 : 1) * (26 + br / 2), py, br / 2 + 4, 20] : el === busEl.current ? [px, py - 26, 46, 52] : [px, py, 18, 18]);
        el.classList.toggle(s.links, ((1 - v.x) / 2) * W < 300 && v.x > 0); // am rechten Rand nach links klappen
      };
      const b = ref.current.getBus()[0];
      r.fahrzeuge(b ? [{ id: "bus", lat: b.lat, lon: b.lon, kurs: b.course, modell: bus3d.current, geist: ref.current.accent }] : []);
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
      const [bx, bz] = b ? r.lokal(b.lat, b.lon) : [1e9, 1e9];
      schilder.current.forEach((a, i) => {
        if (ref.current.follow && a.tu && Math.hypot(a.x - bx, a.z - bz) < 26) return void (a.el.style.visibility = "hidden"); // Bus nicht verdecken
        if ((bild + i) % 15 === 0) a.zu = verdeckt(a);
        lege(a.el, a.x, a.y, a.z, a.zu);
      });
      belegt.current = voll;
      ebene.current?.classList.toggle(m.far, r.steuer.i.d > 2200);
      if (performance.now() - zuletzt > 1000 && r.echt) {
        zuletzt = performance.now();
        const st = r.wetter.messung?.temp, w = r.echt;
        const n = {
          grad: `${Math.round(w.temp)}°`,
          lage: r.lageText(),
          wind: `Wind ${Math.round(w.wind)} km/h`,
          quelle: r.wetter.fehler ? "Wetter derzeit nicht abrufbar, Beispielwetter" : w.quelle === "Messung" && st ? `Gemessen in ${st.station} (DWD)` : "Vorhersage des DWD",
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
  const inhalt = useRef({ lines, points, fitPadding, fokus });
  inhalt.current = { lines, points, fitPadding, fokus };
  useEffect(() => {
    const r = region.current;
    if (!bereit || !aktiv || !r) return;
    if (folgt) {
      r.folgt = "bus";
      r.steuer.gleite({ d: canvas.current!.clientWidth < 700 ? 330 : 290, neig: 37 }, 4); // Drohnenflug: hoch, weit und ruhig
      return () => {
        r.folgt = null;
      };
    }
    const { lines: l, points: p, fitPadding: q } = inhalt.current, W = canvas.current!.clientWidth, H = canvas.current!.clientHeight;
    let pad = q ?? RAND;
    if (pad.left + pad.right > W * 0.8 || pad.top + pad.bottom > H * 0.85) pad = { top: 60, bottom: Math.round(H * 0.45), left: 24, right: 24 };
    pad = { ...pad, top: Math.min(pad.top, 80), bottom: pad.bottom > 200 ? pad.bottom : 50 };
    r.versatz(pad);
    const f = inhalt.current.fokus;
    if (f) return r.flieg({ lat: f.lat, lon: f.lon, abstand: 420, neigung: 34 });
    r.fasse([...l.flatMap((x) => x.coords), ...p.map((x) => [x.lon, x.lat] as [number, number])], { neigung: 40 });
  }, [fitKey, folgt, bereit, aktiv]);
  // Infofeld größer oder kleiner: nur die Bildmitte gleitet mit, Höhe und Blickwinkel bleiben
  useEffect(() => {
    if (bereit && aktiv && folgt) region.current?.versatz({ top: 0, right: 0, left: 2 * dx, bottom: 2 * dy });
  }, [dx, dy, folgt, bereit, aktiv]);

  const nah = folgt && kamera !== "drohne";
  useEffect(() => {
    const r = region.current;
    if (!bereit || !aktiv || !r) return;
    r.blick = nah ? (kamera as "hinterher" | "vorn") : null;
    if (nah) r.steuer.gleite({ d: 90, neig: 24 }, 1.5); // Detailstufen und Schatten auf die Nähe einstellen
    else if (folgt) r.steuer.gleite({ d: canvas.current!.clientWidth < 700 ? 330 : 290, neig: 37 }, 3);
    return () => {
      r.blick = null;
    };
  }, [nah, kamera, folgt, bereit, aktiv]);

  // Antippen: Liniennummer oder nächstgelegene Haltestelle im Umkreis des Fingers
  const start = useRef<[number, number]>([0, 0]);
  const treffer = (px: number, py: number) => {
    const r = region.current, c = canvas.current;
    if (!r || !c) return null;
    const k = c.getBoundingClientRect(), v = r.kam.position.clone();
    const ziele: Ziel[] = schilder.current.flatMap((a) => {
      if (!a.tu || a.zu) return [];
      r.projiziere(a.x, a.y, a.z, v);
      return v.z < 1 ? [{ x: ((v.x + 1) / 2) * k.width, y: ((1 - v.y) / 2) * k.height, r: a.r, tu: a.tu }] : [];
    });
    return naechstes(px - k.left, py - k.top, ziele);
  };
  const zoome = (f: number) => {
    region.current?.steuer.wach();
    region.current?.steuer.zoom(f);
  };

  return (
    <div className={`${s.wrap} ${aktiv ? "" : s.aus}`} aria-hidden={!aktiv}>
      <canvas
        key={versuch}
        ref={canvas}
        className={s.bild}
        tabIndex={aktiv ? 0 : -1}
        onPointerDown={(e) => {
          start.current = [e.clientX, e.clientY];
        }}
        onPointerMove={(e) => {
          if (e.pointerType === "mouse" && !e.buttons) e.currentTarget.style.cursor = treffer(e.clientX, e.clientY) ? "pointer" : "";
        }}
        onClick={(e) => {
          if (Math.hypot(e.clientX - start.current[0], e.clientY - start.current[1]) < 8) treffer(e.clientX, e.clientY)?.tu();
        }}
        aria-label="3D-Karte von Wehr. Ziehen verschiebt, zwei Finger drehen und zoomen." />
      <div ref={ebene} className={`${s.ebene} ${m.map} ${nah ? s.nah : ""}`}>
        <button ref={busEl} type="button" className={s.schild} style={{ zIndex: 5, visibility: "hidden" }} aria-label="Bürgerbus antippen" onClick={() => ref.current.onSelect?.("bus")}>
          <span className={s.busschild} />
        </button>
      </div>
      {sichtbar && wetter && (
        <div className={`${s.wetter} ${folgt ? s.knapp : ""} ${wahl ? s.offen : ""}`}>
          <em>Gerade in Wehr</em>
          <b>{wetter.grad}</b>
          <span>
            <strong>{wetter.lage}</strong>
            <small>{wetter.wind}</small>
            <small className={s.quelle}>{wetter.quelle}</small>
          </span>
          <button type="button" className={s.auf} aria-expanded={wahl} aria-label="Licht und Wetter wählen" onClick={() => setWahl(!wahl)} />
          <div className={s.stimmung} role="group" aria-label="Licht und Wetter in der 3D-Ansicht">
            {STIMMUNGEN.map(([k, name]) => (
              <button
                key={name}
                type="button"
                aria-pressed={schoen === k}
                onClick={() => {
                  setSchoen(k);
                  setWahl(false);
                }}>
                {name}
              </button>
            ))}
          </div>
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
            Tiles (Mapzen, u. a. SRTM, EU-DEM). Wetter: Deutscher Wetterdienst über Bright Sky. Fenster, Türen, Balkone und Farben der Häuser sind nachempfunden. Gut 110 neuere Häuser sind nach OpenStreetMap ergänzt, ihre Dächer teils geschätzt.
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
