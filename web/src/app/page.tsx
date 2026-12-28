"use client";

// BürgerBus Wehr: digitaler Fahrplan. Menü: Fahrplan, Karte, Linien, Info. Haltestelle wählen, Abfahrt antippen, Bus verfolgen.
// Direktlink, z. B. QR-Code am Halt: /?halt=hauptstr. Position nach Fahrplan berechnet, bis ein GPS-Tracker angebunden ist.
import { Suspense, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useSearchParams } from "next/navigation";
import BusMap from "@/components/map/LazyBusMap";
import type { MapBadge, MapBus, MapLine, MapPoint } from "@/components/map/BusMap";
import { IChevron, IInfo, ILinien, IMap, ITafel } from "@/components/Icons";
import { Logo } from "@/components/Logo";
import { LINE, LINES, MIN, SHAPES, STOPS, STOP_LIST, busAt, linePoint, linesAt, nextDepartures, progressOn, splitShape, type Departure } from "@/lib/fahrplan";
import { fmt, tag } from "@/lib/text";
import DreiHalte, { hierIdx } from "./DreiHalte";
import { Haltestelle, Lage, Start } from "./Fahrplan";
import Info from "./Info";
import { Linie, Linien } from "./Linien";
import { LinienNr } from "./Tafel";
import s from "./page.module.css";

export default function Page() {
  return (
    <Suspense>
      <App />
    </Suspense>
  );
}

type Tab = "plan" | "karte" | "linien" | "info";
const MENUE = [
  { id: "plan", name: "Fahrplan", Bild: ITafel },
  { id: "karte", name: "Karte", Bild: IMap },
  { id: "linien", name: "Linien", Bild: ILinien },
  { id: "info", name: "Info", Bild: IInfo },
] as const;
const VORLAUF = 10 * MIN; // Bus auf der Karte ab 10 Min. vor der Abfahrt an Ihrer Haltestelle

function App() {
  const q = useSearchParams();
  const [tab, setTab] = useState<Tab>(() => (q.get("karte") === "3d" && !q.get("halt") ? "karte" : q.get("linie") ? "linien" : "plan"));
  const [stopId, setStopId] = useState<string | null>(() => (STOPS[q.get("halt") ?? ""] ? q.get("halt") : null));
  const [lineSel, setLineSel] = useState<string | null>(() => (LINE[q.get("linie") ?? ""] ? q.get("linie") : null));
  const [selKey, setSelKey] = useState<string | null>(null);
  const [view, setView] = useState<"route" | "3d">(() => (q.get("ansicht") === "strecke" ? "route" : "3d"));
  const [welt3d, setWelt3d] = useState(() => q.get("karte") === "3d");
  const [desktop, setDesktop] = useState<boolean | null>(null);
  const [karteDa, setKarteDa] = useState(false);
  const [unten, setUnten] = useState(200); // Höhe des Infofelds über der Karte
  const [recent, setRecent] = useState<string[]>([]); // zuletzt gewählte Haltestellen, nur im Browser des Fahrgasts
  const [, tick] = useState(0);
  const inhalt = useRef<HTMLDivElement>(null);

  useEffect(() => {
    try {
      const r = JSON.parse(localStorage.getItem("bb-recent") || "[]");
      if (Array.isArray(r)) setRecent(r.filter((x) => typeof x === "string" && STOPS[x]).slice(0, 3));
    } catch {}
    const mq = window.matchMedia("(min-width: 900px)"), read = () => setDesktop(mq.matches);
    read();
    mq.addEventListener?.("change", read);
    const id = setInterval(() => tick((x) => x + 1), 1000);
    return () => {
      clearInterval(id);
      mq.removeEventListener?.("change", read);
    };
  }, []);
  useEffect(() => {
    const p = new URLSearchParams();
    if (stopId && !selKey?.endsWith("-bus")) p.set("halt", stopId);
    if (lineSel && !stopId) p.set("linie", lineSel);
    if (view === "route") p.set("ansicht", "strecke");
    if (welt3d) p.set("karte", "3d");
    history.replaceState(null, "", p.size ? `?${p}` : location.pathname);
  }, [stopId, selKey, lineSel, view, welt3d]);

  const now = Date.now();
  const bus = busAt(now);
  const deps = useMemo(() => (stopId ? nextDepartures(stopId, now, 12) : []), [stopId, Math.floor(now / 15_000)]); // eslint-disable-line react-hooks/exhaustive-deps
  const [halten, setHalten] = useState<Departure | null>(null); // gewählte Fahrt bleibt bis zum Fahrtende offen, auch nach Ihrem Halt
  const sel = deps.find((d) => d.key === selKey) ?? (halten && halten.key === selKey ? halten : null);
  const von = sel ? Math.max(sel.trip.start - 2 * MIN, sel.dep - VORLAUF) : 0;
  const bis = sel ? sel.trip.end : 0;
  const live = !!sel && now >= von && now < bis;

  // ---------- Bedienung ----------
  const nachOben = () => inhalt.current?.scrollTo({ top: 0 });
  const merke = (id: string) =>
    setRecent((r) => {
      const n = [id, ...r.filter((x) => x !== id)].slice(0, 3);
      try {
        localStorage.setItem("bb-recent", JSON.stringify(n));
      } catch {}
      return n;
    });
  const waehleTab = (t: Tab) => {
    setTab(t);
    setSelKey(null);
    setStopId(null);
    setLineSel(null);
    nachOben();
  };
  const pickStop = (id: string) => {
    merke(id);
    setStopId(id);
    setSelKey(null);
    setLineSel(null);
    setTab("plan");
    nachOben();
  };
  const pickDep = (halt: string, d: Departure) => {
    setStopId(halt);
    setLineSel(null);
    setHalten(d);
    setSelKey(d.key);
    setTab("plan");
    nachOben();
  };
  const followBus = () => {
    const b = busAt(Date.now());
    if (!b) return;
    const nx = b.trip.st[Math.min(b.idx + 1, b.trip.st.length - 1)];
    const i = Math.min(b.idx + 1, b.trip.st.length - 2);
    pickDep(b.trip.st[i].id, { key: `${b.trip.key}-bus`, trip: b.trip, linie: b.trip.linie, idx: -1, dep: nx.t, next: nx.id });
  };
  const mitfahrt = sel?.idx === -1; // Bus ohne eigenen Halt verfolgen
  const schliessen = () => {
    setSelKey(null);
    if (mitfahrt) setStopId(null);
  };

  // ---------- Karte ----------
  const getBus = useCallback((): MapBus[] => {
    const t = Date.now();
    if (sel && (t < von || t >= bis)) return [];
    const b = busAt(t);
    return b ? [{ id: "bus", lon: b.lon, lat: b.lat, course: b.course, moving: b.moving, label: `Linie ${b.trip.linie}`, color: LINE[b.trip.linie].color }] : [];
  }, [sel?.key, von, bis]); // eslint-disable-line react-hooks/exhaustive-deps
  const takt = live ? Math.floor(now / 2000) : 0;
  const zeigLinien = lineSel ? [lineSel] : stopId ? linesAt(stopId) : LINES.map((l) => l.linie);
  const lines = useMemo<MapLine[]>(() => {
    if (sel) {
      const c = LINE[sel.linie];
      if (!live) return [{ id: "todo", coords: c.shape, color: c.color, width: 3, opacity: 0.7 }];
      const [done, todo] = splitShape(c.shape, progressOn(sel.trip, Date.now()));
      return [
        { id: "done", coords: done, color: "#ffffff", width: 2, opacity: 0.4 },
        { id: "todo", coords: todo, color: c.color, width: 3, opacity: 0.7 },
      ];
    }
    const a = bus?.trip.linie;
    return SHAPES.filter((x) => zeigLinien.includes(x.linie)).map((x) => ({ id: `l${x.linie}`, coords: x.coords, color: x.color, width: lineSel || x.linie === a ? 3 : 2.5, opacity: lineSel || !a || x.linie === a ? 0.7 : 0.4 }));
  }, [sel?.key, live, stopId, takt, lineSel, bus?.trip.linie]); // eslint-disable-line react-hooks/exhaustive-deps
  const hier = sel && live ? hierIdx(sel.trip, now) : -2;
  const meinHalt = mitfahrt ? null : stopId;
  const stopMarks = useMemo(() => {
    // während der Fahrt nur vorherige, aktuelle, nächste und die eigene Haltestelle
    const h = Math.max(hier, 0);
    const ids = sel
      ? hier > -2
        ? [...sel.trip.st.slice(Math.max(h - 1, 0), h + 2).map((x) => x.id), ...(meinHalt ? [meinHalt] : [])]
        : sel.trip.st.map((x) => x.id)
      : lineSel || stopId
        ? zeigLinien.flatMap((l) => LINE[l].stops.map((x) => x.id))
        : STOP_LIST.map((x) => x.id);
    return [...new Set(ids)].map((id) => ({ id, lon: STOPS[id].lon, lat: STOPS[id].lat, mine: id === meinHalt }));
  }, [sel?.key, hier, stopId, lineSel]); // eslint-disable-line react-hooks/exhaustive-deps
  const naechster = sel && hier > -2 ? (sel.trip.st[hier + 1]?.id ?? null) : null;
  const points = useMemo<MapPoint[]>(() => {
    const p = (id: string, label: string) => ({ id, lon: STOPS[id].lon, lat: STOPS[id].lat, label });
    return [...(meinHalt ? [p(meinHalt, STOPS[meinHalt].name)] : []), ...(naechster && naechster !== meinHalt ? [p(naechster, STOPS[naechster].name)] : [])];
  }, [meinHalt, naechster]);
  const badges = useMemo<MapBadge[]>(() => (sel ? [] : zeigLinien.map((l) => ({ id: `b${l}`, ...linePoint(l, 0.5), text: l, color: LINE[l].color }))), [sel?.key, stopId, lineSel]); // eslint-disable-line react-hooks/exhaustive-deps

  const karteVorn = desktop === true || tab === "karte" || !!sel;
  useEffect(() => {
    if (desktop !== null && karteVorn) setKarteDa(true); // Handy: Karte erst laden, wenn sie gebraucht wird
  }, [desktop, karteVorn]);
  const beob = useRef<ResizeObserver | null>(null);
  const messe = useCallback((el: HTMLElement | null) => {
    beob.current?.disconnect();
    if (!el) return;
    beob.current = new ResizeObserver(() => setUnten(Math.round((window.innerHeight - el.getBoundingClientRect().top) / 12) * 12));
    beob.current.observe(el);
  }, []);

  if (desktop === null) return <main className={s.page} />;
  const follow3d = view === "3d" && live;

  // ---------- Fahrt ----------
  const fahrt = () => {
    const d = sel!;
    const m = Math.ceil((d.dep - now) / MIN);
    let titel: React.ReactNode, unter: string;
    if (now >= bis) {
      titel = "Die Fahrt ist beendet";
      unter = `Ankunft Hauptstraße ${fmt(bis)} Uhr`;
    } else if (!live) {
      titel = `${tag(d.dep, now)}, ${fmt(d.dep)} Uhr`;
      unter = `Ab ${fmt(von)} Uhr sehen Sie hier den Bus.`;
    } else if (mitfahrt) {
      titel = "Der Bus ist unterwegs";
      unter = LINE[d.linie].name;
    } else if (now < d.dep - 0.3 * MIN) {
      titel = m <= 1 ? "Der Bus ist gleich da" : <>Noch {m} Minuten</>;
      unter = `${STOPS[stopId!].name}, ${fmt(d.dep)} Uhr`;
    } else if (now < d.dep + 0.3 * MIN) {
      titel = "Der Bus ist da";
      unter = STOPS[stopId!].name;
    } else {
      titel = "Gute Fahrt!";
      unter = LINE[d.linie].name;
    }
    return (
      <>
        <div className={s.fahrtKopf}>
          <div>
            <h1>{titel}</h1>
            <p>{unter}</p>
          </div>
          <LinienNr linie={d.linie} />
        </div>
        {live && <DreiHalte trip={d.trip} now={now} mein={d.idx} farbe={LINE[d.linie].color} />}
        {now >= bis && bus && (
          <button type="button" className={s.haupt} onClick={followBus}>
            Weiter mit Linie {bus.trip.linie}
          </button>
        )}
        {live && (
          <div className={s.wahl} role="group" aria-label="Ansicht der Fahrt">
            <button type="button" aria-pressed={view === "3d"} onClick={() => setView("3d")}>
              Mitfahren
            </button>
            <button type="button" aria-pressed={view === "route"} onClick={() => setView("route")}>
              Ganze Strecke
            </button>
          </div>
        )}
      </>
    );
  };
  const seite =
    tab === "info" ? (
      <Info />
    ) : tab === "linien" ? (
      lineSel ? (
        <Linie linie={lineSel} bus={bus} now={now} onZurueck={() => setLineSel(null)} onHalt={pickStop} onKarte={desktop ? undefined : () => setTab("karte")} />
      ) : (
        <Linien
          bus={bus}
          now={now}
          onLinie={(l) => {
            setLineSel(l);
            nachOben();
          }}
        />
      )
    ) : stopId ? (
      <Haltestelle key={stopId} id={stopId} now={now} onZurueck={() => setStopId(null)} onAbfahrt={pickDep} />
    ) : (
      <Start bus={bus} now={now} recent={recent} onHalt={pickStop} onAbfahrt={pickDep} onFolgen={followBus} />
    );
  const menue = (
    <nav className={s.menue} aria-label="Menü">
      {MENUE.filter((x) => !desktop || x.id !== "karte").map(({ id, name, Bild }) => (
        <button key={id} type="button" aria-current={(desktop && tab === "karte" ? "plan" : tab) === id ? "page" : undefined} onClick={() => waehleTab(id)}>
          <Bild />
          {name}
        </button>
      ))}
    </nav>
  );
  const kopf = (
    <header className={s.kopf}>
      <Logo className={s.marke} />
      <time>
        <b>{fmt(now)}</b>
        {new Date(now).toLocaleDateString("de-DE", { weekday: "long" })}
      </time>
    </header>
  );
  const pad = desktop ? { top: 90, bottom: 60, left: 500, right: 90 } : { top: 80, bottom: unten + 20, left: 36, right: 36 };

  return (
    <main className={`${s.page} ${desktop ? s.desk : ""}`}>
      {karteDa && (
        <BusMap
          aktiv={karteVorn}
          getBus={getBus}
          onSelect={sel ? undefined : followBus}
          onStop={pickStop}
          lines={lines}
          points={points}
          badges={badges}
          stops={stopMarks}
          fitKey={follow3d || !karteVorn ? undefined : `${stopId}-${lineSel}-${sel?.key}-${live}-${desktop ? "d" : unten}-${view}`}
          fitPadding={pad}
          follow={follow3d ? { tilt: 60, zoom: 18, dx: desktop ? 240 : 0, dy: desktop ? 0 : Math.round(unten / 2) } : null}
          start3d={welt3d}
          onBase={setWelt3d}
          className={s.map}
        />
      )}
      {desktop ? (
        <aside className={s.panel}>
          {kopf}
          {menue}
          <div ref={inhalt} className={s.inhalt}>
            {sel ? (
              <>
                <button type="button" className={s.zurueck} onClick={schliessen}>
                  <IChevron /> Zurück
                </button>
                {fahrt()}
              </>
            ) : (
              seite
            )}
          </div>
        </aside>
      ) : sel ? (
        <>
          <button type="button" className={`${s.zurueck} ${s.schwebt}`} onClick={schliessen}>
            <IChevron /> Zurück
          </button>
          <section ref={messe} className={s.feld}>
            {fahrt()}
          </section>
        </>
      ) : tab === "karte" ? (
        <div ref={messe} className={s.feldUeberMenue}>
          <section className={s.feld}>
            {lineSel ? (
              <div className={s.fahrtKopf}>
                <div>
                  <h1>{LINE[lineSel].name}</h1>
                  <p>Haltestelle antippen für die Abfahrten.</p>
                </div>
                <LinienNr linie={lineSel} />
              </div>
            ) : (
              <Lage bus={bus} now={now} onFolgen={followBus} knapp />
            )}
          </section>
          {menue}
        </div>
      ) : (
        <div className={s.blatt}>
          {kopf}
          <div ref={inhalt} className={s.inhalt}>
            {seite}
          </div>
          {menue}
        </div>
      )}
    </main>
  );
}
