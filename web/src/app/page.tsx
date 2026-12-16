"use client";

// Fahrgast-Ansicht BürgerBus Wehr: Wo ist der Bus? Haltestelle wählen → nächste Abfahrten → Abfahrt antippen →
// Bus live verfolgen (Strecke von oben oder Mitfahren in 3D). Direktlink, z. B. QR-Code am Halt: /?halt=hauptstr
// Position nach Fahrplan berechnet, bis ein GPS-Tracker angebunden ist (Phase 2).
// Immer Echtzeit: fährt der Bus gerade nicht, zeigt die Seite die nächste Fahrt und die Betriebszeiten.
import { Suspense, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useSearchParams } from "next/navigation";
import BusMap from "@/components/map/LazyBusMap";
import type { MapBadge, MapBus, MapLine, MapPoint } from "@/components/map/BusMap";
import { IChevron, IHistory, IMoon, IPin, ISearch, ISun } from "@/components/Icons";
import { Logo } from "@/components/Logo";
import {
  LINE,
  LINES,
  MIN,
  SHAPES,
  SOURCE,
  STOPS,
  STOP_LIST,
  SERVICE_HOURS,
  busAt,
  linePoint,
  linesAt,
  midnight,
  nextDepartures,
  nextRoundStart,
  progressOn,
  splitShape,
  type Departure,
} from "@/lib/fahrplan";
import Drawer from "./Drawer";
import RouteStrip from "./RouteStrip";
import s from "./page.module.css";

export default function Page() {
  return (
    <Suspense>
      <App />
    </Suspense>
  );
}

const VORLAUF = 10 * MIN; // Live-Ortung ab 10 Min. vor der Abfahrt an Ihrer Haltestelle

const fmt = (t: number) => new Date(t).toLocaleTimeString("de-DE", { hour: "2-digit", minute: "2-digit" });
const norm = (x: string) => x.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/ß/g, "ss").replace(/[^a-z0-9]+/g, " ").trim();
/** Schnellwahl, bis Fahrgäste eigene Haltestellen gewählt haben */
const QUICK = ["hauptstr", "ekz", "novartis", "kirche"];

function dayLabel(t: number, now: number) {
  const d = midnight(t), n = midnight(now);
  if (d === n) return "";
  if (d - n < 2 * 86_400_000 && d > n) return "morgen ";
  return new Date(t).toLocaleDateString("de-DE", { weekday: "short" }) + " ";
}
/** Google Maps läuft auch ohne WebGL (dann flache Karte); Testschalter für die Ansicht ohne Karte: ?ohnekarte */
function canMap() {
  try {
    return !new URLSearchParams(location.search).has("ohnekarte");
  } catch {
    return true;
  }
}

function App() {
  const q = useSearchParams();
  const [stopId, setStopId] = useState<string | null>(() => {
    const h = q.get("halt");
    return h && STOPS[h] ? h : null;
  });
  const [selKey, setSelKey] = useState<string | null>(null);
  const [, tick] = useState(0);
  const [env, setEnv] = useState<{ map: boolean; desktop: boolean } | null>(null);
  const [open, setOpen] = useState(false);
  const [sizes, setSizes] = useState({ peek: 220, full: 520 });
  const [query, setQuery] = useState("");
  const [geo, setGeo] = useState<"idle" | "busy" | "fail">("idle");
  const [view, setView] = useState<"route" | "3d">(() => (q.get("ansicht") === "strecke" ? "route" : "3d"));
  const [lineSel, setLineSel] = useState<string | null>(() => (q.get("linie") && LINE[q.get("linie")!] ? q.get("linie") : null));
  const [busCard, setBusCard] = useState(false);
  const [dark, setDark] = useState(false);
  // zuletzt gewählte Haltestellen, nur im Browser des Fahrgasts gespeichert
  const [recent, setRecent] = useState<string[]>([]);
  useEffect(() => {
    try {
      const r = JSON.parse(localStorage.getItem("bb-recent") || "[]");
      if (Array.isArray(r)) setRecent(r.filter((x) => typeof x === "string" && STOPS[x]).slice(0, 3));
    } catch {}
  }, []);
  useEffect(() => setDark(document.documentElement.dataset.theme === "dark"), []);
  const toggleTheme = () => {
    const d = !dark;
    setDark(d);
    if (d) document.documentElement.dataset.theme = "dark";
    else delete document.documentElement.dataset.theme;
  };

  useEffect(() => {
    const mq = window.matchMedia("(min-width: 900px)");
    const read = () => setEnv({ map: canMap(), desktop: mq.matches });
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
    if (stopId) p.set("halt", stopId);
    if (lineSel && !stopId) p.set("linie", lineSel);
    if (view === "route") p.set("ansicht", "strecke");
    const qs = p.toString();
    history.replaceState(null, "", qs ? `?${qs}` : location.pathname);
  }, [stopId, lineSel, view]);

  const clock = useCallback(() => Date.now(), []);
  const now = clock();

  const deps = useMemo(() => (stopId ? nextDepartures(stopId, now, 8) : []), [stopId, Math.floor(now / 15_000)]); // eslint-disable-line react-hooks/exhaustive-deps
  const sel: Departure | null = useMemo(() => deps.find((d) => d.key === selKey) ?? null, [deps, selKey]);
  // Live-Fenster der gewählten Abfahrt: ab 10 Min. vorher bis Ende der Linienfahrt
  const win = sel ? { from: Math.max(sel.trip.start - 2 * MIN, sel.dep - VORLAUF), until: sel.trip.end } : null;
  const inWindow = !!win && now >= win.from && now < win.until;

  const pickStop = (id: string) => {
    setStopId(id);
    setRecent((r) => {
      const n = [id, ...r.filter((x) => x !== id)].slice(0, 3);
      try {
        localStorage.setItem("bb-recent", JSON.stringify(n));
      } catch {}
      return n;
    });
    setSelKey(null);
    setQuery("");
    setLineSel(null);
    setBusCard(false);
    setOpen(true);
  };
  const closeStop = () => {
    setStopId(null);
    setSelKey(null);
    setLineSel(null);
    setQuery("");
    setOpen(false);
  };
  const pickDep = (d: Departure) => {
    setSelKey(d.key);
    setOpen(false);
  };
  const followBus = () => {
    const b = busAt(clock());
    if (!b) return;
    const nx = b.trip.st[Math.min(b.idx + 1, b.trip.st.length - 1)];
    setStopId(nx.id);
    setLineSel(null);
    setBusCard(false);
    const d = nextDepartures(nx.id, clock(), 4).find((x) => x.trip.key === b.trip.key);
    setSelKey(d?.key ?? null);
    setOpen(false);
  };

  const nearMe = () => {
    if (!navigator.geolocation) return setGeo("fail");
    setGeo("busy");
    navigator.geolocation.getCurrentPosition(
      (p) => {
        let best = STOP_LIST[0], bd = Infinity;
        for (const x of STOP_LIST) {
          const d = (x.lat - p.coords.latitude) ** 2 + ((x.lon - p.coords.longitude) * Math.cos((x.lat * Math.PI) / 180)) ** 2;
          if (d < bd) {
            bd = d;
            best = x;
          }
        }
        setGeo("idle");
        pickStop(best.id);
      },
      () => setGeo("fail"),
      { enableHighAccuracy: false, timeout: 8000, maximumAge: 120_000 },
    );
  };

  // Bus auf der Karte: in der Übersicht immer, bei gewählter Abfahrt nur im Live-Fenster
  const getBus = useCallback((): MapBus[] => {
    const t = clock();
    if (sel && win && (t < win.from || t >= win.until)) return [];
    const b = busAt(t);
    if (!b) return [];
    return [{ id: "bus", lon: b.lon, lat: b.lat, course: b.course, moving: b.moving, label: `Linie ${b.trip.linie}`, color: LINE[b.trip.linie].color }];
  }, [clock, sel, win?.from, win?.until]); // eslint-disable-line react-hooks/exhaustive-deps

  const bus = busAt(now);
  const follow3d = view === "3d" && !!sel && inWindow;
  const progKey = inWindow ? Math.floor(now / 2000) : 0;
  const lines = useMemo<MapLine[]>(() => {
    if (sel) {
      const c = LINE[sel.linie];
      if (inWindow) {
        const [done, todo] = splitShape(c.shape, progressOn(sel.trip, clock()));
        return [
          { id: "done", coords: done, color: "#ffffff", width: 2, opacity: 0.4 },
          { id: "todo", coords: todo, color: c.color, width: 3, opacity: 0.7 },
        ];
      }
      return [{ id: "todo", coords: c.shape, color: c.color, width: 3, opacity: 0.7 }];
    }
    const show = lineSel ? [lineSel] : stopId ? linesAt(stopId) : LINES.map((l) => l.linie);
    const active = bus?.trip.linie;
    return SHAPES.filter((x) => show.includes(x.linie)).map((x) => ({
      id: `l${x.linie}`,
      coords: x.coords,
      color: x.color,
      width: lineSel || x.linie === active ? 3 : 2.5,
      opacity: lineSel || !active || x.linie === active ? 0.7 : 0.4,
    }));
  }, [sel, stopId, progKey, lineSel, bus?.trip.linie]); // eslint-disable-line react-hooks/exhaustive-deps

  const nextStopId = sel && inWindow ? (sel.trip.st.find((x) => x.t > now)?.id ?? null) : null;
  const stopMarks = useMemo(() => {
    // Übersicht: alle Halte antippbar; sonst die Halte der gewählten Linie bzw. Fahrt
    const ids = sel ? sel.trip.st.map((x) => x.id) : lineSel ? LINE[lineSel].stops.map((x) => x.id) : stopId ? linesAt(stopId).flatMap((l) => LINE[l].stops.map((x) => x.id)) : STOP_LIST.map((x) => x.id);
    return [...new Set(ids)].map((id) => ({ id, lon: STOPS[id].lon, lat: STOPS[id].lat, mine: id === stopId }));
  }, [sel, stopId, lineSel]);
  const points = useMemo<MapPoint[]>(() => {
    const out: MapPoint[] = [];
    if (stopId) out.push({ id: stopId, lon: STOPS[stopId].lon, lat: STOPS[stopId].lat, label: STOPS[stopId].name });
    if (nextStopId && nextStopId !== stopId) out.push({ id: `n-${nextStopId}`, lon: STOPS[nextStopId].lon, lat: STOPS[nextStopId].lat, label: `Nächster Halt: ${STOPS[nextStopId].name}` });
    return out;
  }, [stopId, nextStopId]);

  // Liniennummern auf der Karte (Übersicht und Linienauswahl)
  const badges = useMemo<MapBadge[]>(() => {
    if (sel) return [];
    const show = lineSel ? [lineSel] : stopId ? linesAt(stopId) : LINES.map((l) => l.linie);
    return show.map((l) => ({ id: `b${l}`, ...linePoint(l, 0.5), text: l, color: LINE[l].color }));
  }, [sel, stopId, lineSel]);

  const results = useMemo(() => {
    const k = norm(query);
    if (!k) return [];
    const words = k.split(" ");
    return STOP_LIST.filter((x) => words.every((w) => norm(x.name).includes(w))).slice(0, 8);
  }, [query]);

  const minuteKey = Math.floor(now / 60_000);
  const lineInfo = useMemo(() => {
    const t0 = clock();
    return new Map(
      LINES.map((l) => {
        const d = nextDepartures(l.stops[0].id, t0, 12).find((x) => x.linie === l.linie && x.idx === 0);
        return [l.linie, { running: bus?.trip.linie === l.linie, next: d?.dep ?? null }] as const;
      }),
    );
  }, [minuteKey, bus?.trip.linie]); // eslint-disable-line react-hooks/exhaustive-deps
  const lineStops = useMemo(() => {
    if (!lineSel) return null;
    const l = LINE[lineSel];
    const t0 = clock();
    // die laufende bzw. nächste Fahrt dieser Linie, damit die Zeiten von oben nach unten durchlaufen
    const run = bus?.trip.linie === lineSel ? bus.trip : null;
    const trip = run ?? nextDepartures(l.stops[0].id, t0, 12).find((d) => d.linie === l.linie && d.idx === 0)?.trip ?? null;
    return { l, trip };
  }, [lineSel, minuteKey, bus?.trip.key]); // eslint-disable-line react-hooks/exhaustive-deps

  // Desktop: Fahrtverlauf im Panel zum Bus bzw. zu Ihrem Halt mitscrollen
  const busStep = sel && inWindow ? sel.trip.st.filter((x) => now >= x.t).length : -1;
  useEffect(() => {
    if (!env?.desktop || !selKey) return;
    const el = document.querySelector(`.${s.trip} .${s.here}`) ?? document.querySelector(`.${s.trip} .${s.me}`);
    el?.scrollIntoView({ block: "nearest", behavior: "smooth" });
  }, [env?.desktop, selKey, busStep]);
  if (!env) return <main className={s.page} />;

  // ---------- Texte ----------
  let phase: "pick" | "stop" | "wait" | "approach" | "boarding" | "after" = "pick";
  if (sel && win) phase = now < win.from ? "wait" : now < sel.dep - 0.3 * MIN ? "approach" : now < sel.dep + 0.3 * MIN ? "boarding" : "after";
  else if (stopId) phase = "stop";
  const L = sel ? LINE[sel.linie] : null;

  let title: React.ReactNode;
  let sub: string;
  const nextRun = bus ? null : nextRoundStart(now);
  if (phase === "pick") {
    if (bus) {
      const nx = bus.trip.st.find((x) => x.t > now);
      title = <>Der Bürgerbus ist <em>unterwegs</em></>;
      sub = `Linie ${bus.trip.linie} · ${LINE[bus.trip.linie].name}${nx ? ` · nächster Halt ${STOPS[nx.id].name} um ${fmt(nx.t)} Uhr` : ""}`;
    } else {
      title = nextRun ? <>Nächste Fahrt <em>{dayLabel(nextRun, now) || "heute "}{fmt(nextRun)} Uhr</em></> : <>Derzeit kein Betrieb</>;
      sub = "Ab Hauptstraße. Haltestelle wählen, um Ihre Abfahrtszeiten zu sehen.";
    }
  } else if (phase === "stop") {
    const n = deps[0];
    // Umbruchstellen nach „/“, damit lange Haltestellennamen nicht über den Rand laufen
    const nm = STOPS[stopId!].name.replace(/\//g, "/\u200b");
    title = <span className={nm.length > 24 ? s.longTitle : undefined}>{nm}</span>;
    sub = n ? `Nächste Abfahrt ${dayLabel(n.dep, now)}${fmt(n.dep)} Uhr · Linie ${n.linie} (${LINE[n.linie].name})` : "In den nächsten Tagen hält der Bürgerbus hier nicht.";
  } else {
    const d = sel!;
    if (phase === "wait") {
      const day = dayLabel(d.dep, now).trim();
      title = <>{day ? day[0].toUpperCase() + day.slice(1) + ", " : "Heute, "}<em>{fmt(d.dep)} Uhr</em></>;
    }
    else if (phase === "approach") {
      const m = Math.ceil((d.dep - now) / MIN);
      title = m <= 1 ? <>Der Bus ist <em>gleich da</em></> : <>Der Bus ist in <em>{m} Min.</em> da</>;
    } else if (phase === "boarding") title = <>Der Bus <em>ist da</em></>;
    else title = <>Gute Fahrt!</>;
    sub = `Linie ${d.linie} · ${L!.name}`;
  }

  const visible = env.desktop ? 0 : open ? sizes.full : sizes.peek;
  const fitPadding = env.desktop ? { top: 110, bottom: 120, left: 480, right: 110 } : { top: 80, bottom: visible + 24, left: 36, right: 36 };

  const quick = (recent.length ? recent : QUICK).filter((id) => id !== stopId);
  const quickList = quick.length > 0 && (
    <div className={s.quick} data-nodrag role="group" aria-label={recent.length ? "Zuletzt gewählt" : "Häufig gewählt"}>
      <span className={s.quickHead}>
        <IHistory /> {recent.length ? "Zuletzt gewählt" : "Häufig gewählt"}
      </span>
      {quick.map((id) => (
        <button key={id} type="button" onClick={() => pickStop(id)}>
          <span>{STOPS[id].name}</span>
          <IChevron />
        </button>
      ))}
    </div>
  );
  const search = (
    <div className={`${s.field} ${s.searchCard}`}>
      <label htmlFor="suche">{stopId ? "Andere Haltestelle" : "Wo steigen Sie ein?"}</label>
      <div className={s.searchRow}>
        <div className={s.searchBox}>
          <ISearch />
          <input id="suche" name="haltestelle" type="search" inputMode="search" autoComplete="off" spellCheck={false} placeholder="Haltestelle suchen …" value={query} onChange={(e) => setQuery(e.target.value)} />
        </div>
        <button type="button" className="btn" onClick={nearMe} disabled={geo === "busy"} aria-label="Haltestelle in meiner Nähe">
          <IPin /> {geo === "busy" ? "Suche …" : "Nähe"}
        </button>
      </div>
      {stopId && !query && quickList}

      {geo === "fail" && <small className={s.hint}>Standort nicht verfügbar. Bitte Haltestelle eintippen.</small>}
      {results.length > 0 && (
        <ul className={s.results} data-nodrag>
          {results.map((x) => (
            <li key={x.id}>
              <button type="button" onClick={() => pickStop(x.id)}>
                {x.name}
              </button>
            </li>
          ))}
        </ul>
      )}
      {query && results.length === 0 && <small className={s.hint}>Keine Haltestelle des Bürgerbusses gefunden.</small>}
    </div>
  );

  const linePicker = (
    <div className={s.field}>
      <span>Oder nach Linie</span>
      <div className={s.lineChips} data-nodrag role="group" aria-label="Linie wählen">
        {LINES.map((l) => {
          const info = lineInfo.get(l.linie);
          return (
            <button
              key={l.linie}
              type="button"
              className={lineSel === l.linie ? s.on : ""}
              aria-pressed={lineSel === l.linie}
              style={{ ["--lc" as string]: l.color }}
              onClick={() => {
                setLineSel(lineSel === l.linie ? null : l.linie);
                setStopId(null);
                setSelKey(null);
                setOpen(true);
              }}
            >
              <span className={s.lnNum}>{l.linie}</span>
              <span className={s.lnRoute}>{l.name}</span>
              <span className={s.lnMeta}>
                {info?.running ? (
                  <>
                    <i className={s.dot} /> Bus unterwegs
                  </>
                ) : info?.next ? (
                  `nächste ${dayLabel(info.next, now)}${fmt(info.next)}`
                ) : (
                  `${l.km} km`
                )}
              </span>
            </button>
          );
        })}
      </div>
    </div>
  );

  const lineList = lineStops && (
    <div className={s.field}>
      <span>
        Linie {lineStops.l.linie} · {lineStops.l.name} · ca. {lineStops.l.dur} Min.
        {lineStops.trip && ` · ${bus?.trip.key === lineStops.trip.key ? "laufende Fahrt" : `nächste Fahrt ${dayLabel(lineStops.trip.start, now)}${fmt(lineStops.trip.start)} Uhr`}`}
      </span>
      <ol className={s.stopList} data-nodrag>
        {(lineStops.trip ? lineStops.trip.st : lineStops.l.stops.map((x) => ({ id: x.id, t: 0 }))).map(({ id, t }, i) => (
          <li key={`${id}-${i}`} className={t && t < now ? s.past : ""}>
            <button type="button" onClick={() => pickStop(id)}>
              <i aria-hidden="true" style={{ background: lineStops.l.color }} />
              <b>{STOPS[id].name}</b>
              <em>{t ? fmt(t) : ""}</em>
            </button>
          </li>
        ))}
      </ol>
    </div>
  );

  let hereIdx = -1;
  if (sel && inWindow) sel.trip.st.forEach((x, i) => (now >= x.t ? (hereIdx = i) : null));
  const tripList = sel && (
    <div className={s.field}>
      <span>Fahrtverlauf · Linie {sel.linie}</span>
      <ol className={`${s.stopList} ${s.trip}`} data-nodrag>
        {sel.trip.st.map((x, i) => (
          <li key={`${x.id}-${i}`} className={`${i < hereIdx ? s.past : ""} ${i === hereIdx ? s.here : ""} ${i === sel.idx ? s.me : ""}`}>
            <div>
              <i aria-hidden="true" />
              <b>{STOPS[x.id].name}</b>
              <em>{fmt(x.t)}</em>
            </div>
            {i === hereIdx && <small>{now < x.t + 0.3 * MIN ? "Bus hält hier" : "Bus unterwegs zum nächsten Halt"}</small>}
          </li>
        ))}
      </ol>
    </div>
  );

  const clockLabel = `${new Date(now).toLocaleDateString("de-DE", { weekday: "short" })} ${fmt(now)} Uhr`;
  const viewSeg = sel && env.map && (
    <div className={s.viewSeg} role="group" aria-label="Kartenansicht der Fahrt" data-nodrag data-on={view}>
      <button type="button" className={view === "route" ? s.on : ""} aria-pressed={view === "route"} onClick={() => setView("route")}>
        Strecke
      </button>
      <button type="button" className={view === "3d" ? s.on : ""} aria-pressed={view === "3d"} onClick={() => setView("3d")}>
        Mitfahren 3D
      </button>
    </div>
  );
  const peek = (
    <>
      <div className={`${s.status} ${bus || (sel && inWindow) ? s.statusLive : ""}`}>
        <div className={s.live}>
          <span className={(sel ? inWindow : bus) ? s.dot : s.off} />
          <span className={s.liveText}>
            {sel ? (inWindow ? "Live nach Fahrplan" : `Live ab ${fmt(win!.from)} Uhr`) : bus ? `Bus unterwegs · Linie ${bus.trip.linie}` : "Zurzeit keine Fahrt"}
          </span>
          <time className={s.now}>{clockLabel}</time>
        </div>
        <div className={s.headRow}>
          <h1 key={`${stopId}-${sel?.key}-${phase}`} className={s.swap}>
            {title}
          </h1>
          {(stopId || lineSel) && (
            <button type="button" className={s.close} onClick={closeStop} aria-label="Zurück zur Übersicht" title="Zurück zur Übersicht">
              <span aria-hidden="true">×</span>
            </button>
          )}
        </div>
        <p className={s.sub}>{sub}</p>
      </div>
      {sel && !env.desktop && <RouteStrip trip={sel.trip} mine={sel.idx} here={hereIdx} color={LINE[sel.linie].color} />}
      {viewSeg}
      {!stopId && !lineSel && search}
    </>
  );

  const hours = (
    <div className={s.field}>
      <span>Betriebszeiten</span>
      <dl className={s.hours}>
        {SERVICE_HOURS.map((h) => (
          <div key={h.days}>
            <dt>{h.days}</dt>
            <dd>
              {h.from} – {h.to} Uhr
            </dd>
          </div>
        ))}
      </dl>
      <small className={s.hint}>Nicht an Wochenenden und gesetzlichen Feiertagen. Start und Ziel jeder Runde: Hauptstraße.</small>
    </div>
  );

  const viewKey = `${stopId ?? ""}|${lineSel ?? ""}|${sel?.key ?? ""}`;
  const more = (
    <div key={viewKey} className={s.stack}>
      {sel && win && (
        <div className={s.win} aria-hidden="true">
          <div className={s.bar}>
            <span style={{ width: `${Math.min(1, Math.max(0, (now - win.from) / (win.until - win.from))) * 100}%` }} />
          </div>
          <div className={s.ends}>
            <span>Start {fmt(sel.trip.start)}</span>
            <span>Ihr Halt {fmt(sel.dep)}</span>
            <span>Ende {fmt(sel.trip.end)}</span>
          </div>
        </div>
      )}
      {tripList}
      {!stopId && !lineSel && !query && quickList && <div className={s.searchCard}>{quickList}</div>}
      {!stopId && linePicker}
      {!stopId && lineList}
      {stopId && !query && (
        <div className={s.field}>
          <span>Nächste Abfahrten</span>
          {deps.length === 0 ? (
            <p className={s.sub}>In den nächsten Tagen hält der Bürgerbus hier nicht.</p>
          ) : (
            <ul className={s.deps} data-nodrag>
              {deps.map((d, i) => {
                const from = Math.max(d.trip.start - 2 * MIN, d.dep - VORLAUF);
                const live = now >= from && now < d.trip.end;
                const m = Math.round((d.dep - now) / MIN);
                const last = d.trip.st[d.trip.st.length - 1].id;
                return (
                  <li key={d.key} style={{ ["--i" as string]: Math.min(i, 7) }}>
                    <button type="button" className={sel?.key === d.key ? s.on : ""} onClick={() => pickDep(d)} aria-pressed={sel?.key === d.key}>
                      <time>
                        {dayLabel(d.dep, now) && <small>{dayLabel(d.dep, now)}</small>}
                        {fmt(d.dep)}
                      </time>
                      <span className={s.depMain}>
                        <span className={s.depLine}>
                          <span className={s.lineTag} style={{ ["--lc" as string]: LINE[d.linie].color }}>
                            {d.linie}
                          </span>
                          <span className={s.dest}>{LINE[d.linie].name}</span>
                        </span>
                        <small>
                          weiter nach {STOPS[d.next].name}
                          {last === "hauptstr" && d.next !== "hauptstr" ? " · zurück zur Hauptstraße" : ""}
                        </small>
                      </span>
                      <span className={live ? s.liveTag : s.inTag}>{live ? (now >= d.dep ? "unterwegs" : "Live") : m > 0 && m < 60 ? `in ${m} Min.` : ""}</span>
                      <IChevron className={s.chev} />
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
          {STOPS[stopId].approx && <small className={s.hint}>Hinweis: Die Lage dieser Haltestelle auf der Karte ist ungefähr eingezeichnet.</small>}
        </div>
      )}
      {stopId && search}
      {!stopId && !sel && hours}
      <button type="button" className={`btn ${s.themeRow}`} onClick={toggleTheme}>
        {dark ? <ISun /> : <IMoon />} {dark ? "Helle Ansicht" : "Dunkle Ansicht"}
      </button>
      <details className={s.why}>
        <summary>So funktioniert die Live-Karte</summary>
        <div>
          <ul>
            <li>Haltestelle eintippen oder „Nähe“ drücken, dann die gewünschte Abfahrt antippen.</li>
            <li>Ab 10 Minuten vor der Abfahrt sehen Sie, wo der Bus laut Fahrplan gerade ist und wann er bei Ihnen ankommt.</li>
            <li>„Mitfahren 3D“ zeigt die Fahrt aus der Sicht hinter dem Bus, „Strecke“ die ganze Linie von oben.</li>
            <li>Ohne App und ohne Anmeldung, auf jedem Handy; per QR-Code an der Haltestelle.</li>
          </ul>
        </div>
      </details>
      <p className={s.legal}>
        {SOURCE}. Der Bürgerbus fährt nicht an Wochenenden und gesetzlichen Feiertagen. Die Position wird derzeit aus dem Fahrplan berechnet; Verspätungen sind noch nicht
        sichtbar. Datenschutz: Von Fahrgästen werden keine Daten erhoben, Ihr Standort („Nähe“) und die zuletzt gewählten Haltestellen bleiben in Ihrem Browser. Karte: Google Maps (es gelten die Datenschutzhinweise von Google).
      </p>
    </div>
  );

  return (
    <main className={`${s.page} ${env.desktop ? s.desk : ""}`}>
      {env.map ? (
        <BusMap
          getBus={getBus}
          onSelect={sel ? undefined : () => setBusCard(true)}
          lines={lines}
          points={points}
          badges={badges}
          stops={stopMarks}
          onStop={pickStop}
          fitKey={follow3d ? undefined : `${stopId}-${lineSel}-${sel?.key}-${env.desktop ? "d" : open ? "o" : "c"}-${sizes.peek}-${view}`}
          fitPadding={fitPadding}
          follow={follow3d ? { tilt: 60, zoom: 18, dx: env.desktop ? 215 : 0, dy: env.desktop ? 0 : Math.round(visible / 2) } : null}
          className={s.map}
        />
      ) : (
        <div className={s.band} style={{ paddingBottom: visible + 24 }}>
          <p className={s.bandNote}>Die Kartenansicht ist in diesem Browser nicht verfügbar. Abfahrten und Fahrtverlauf funktionieren trotzdem.</p>
        </div>
      )}

      <header className={s.top}>
        <div className={s.brand}>
          <Logo className={s.wordmark} />
          <button type="button" className={s.theme} onClick={toggleTheme} aria-label={dark ? "Helle Ansicht" : "Dunkle Ansicht"} title={dark ? "Helle Ansicht" : "Dunkle Ansicht"}>
            {dark ? <ISun /> : <IMoon />}
          </button>
        </div>
      </header>

      {busCard && !sel && bus && (
        <div className={s.vcard} role="dialog" aria-label={`Linie ${bus.trip.linie}`} style={env.desktop ? undefined : { top: "auto", bottom: visible + 12 }}>
          <div className={s.vhead}>
            <span className={s.lineTag} style={{ ["--lc" as string]: LINE[bus.trip.linie].color }}>
              {bus.trip.linie}
            </span>
            <b>{LINE[bus.trip.linie].name}</b>
            <button type="button" className={s.vx} onClick={() => setBusCard(false)} aria-label="Schließen">
              ×
            </button>
          </div>
          {(() => {
            const nx = bus.trip.st.find((x) => x.t > now);
            return nx ? (
              <p>
                Nächster Halt: <b>{STOPS[nx.id].name}</b> · {fmt(nx.t)} Uhr
              </p>
            ) : null;
          })()}
          <button type="button" className="btn btn-signal" onClick={followBus}>
            Fahrt verfolgen
          </button>
        </div>
      )}

      {env.desktop ? (
        <aside className={s.panel} aria-live="polite">
          {peek}
          {more}
        </aside>
      ) : (
        <Drawer open={open} setOpen={setOpen} onSizes={setSizes} peek={peek}>
          {more}
        </Drawer>
      )}
    </main>
  );
}
