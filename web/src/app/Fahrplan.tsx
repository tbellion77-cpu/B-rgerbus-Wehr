"use client";

// Startseite: Wann fährt der nächste Bus, wo steigen Sie ein, was fährt als Nächstes. Dazu die Seite einer Haltestelle.
import { useMemo, useState } from "react";
import { IChevron, IPin, IPlay, ISearch } from "@/components/Icons";
import { LINE, STOPS, STOP_LIST, nextDepartures, nextRoundStart, type BusPos, type Departure } from "@/lib/fahrplan";
import { fmt, inMin, norm, tag, umbruch } from "@/lib/text";
import DreiHalte from "./DreiHalte";
import Tafel, { LinienNr } from "./Tafel";
import s from "./page.module.css";

/** Schnellwahl, bis Fahrgäste eigene Haltestellen gewählt haben */
const QUICK = ["ekz", "novartis", "kirche"];
const START = "hauptstr";

/** knapp: über der Karte nur eine Zeile statt der drei Halte */
export function Lage({ bus, now, onFolgen, onBeispiel, knapp }: { bus: BusPos | null; now: number; onFolgen: () => void; onBeispiel: () => void; knapp?: boolean }) {
  const nx = bus?.trip.st.find((x) => x.t > now);
  const nr = bus ? null : nextRoundStart(now);
  if (bus)
    return (
      <section className={`${s.lage} ${s.live}`} aria-label="Der Bus ist unterwegs">
        <div className={s.lageKopf}>
          <span className={s.puls} aria-hidden="true" />
          <h2>Der Bus ist unterwegs</h2>
          <LinienNr linie={bus.trip.linie} />
        </div>
        {!knapp ? (
          <DreiHalte trip={bus.trip} now={now} farbe={LINE[bus.trip.linie].color} />
        ) : (
          nx && (
            <p>
              Nächster Halt {fmt(nx.t)} Uhr: <b>{umbruch(STOPS[nx.id].name)}</b>
            </p>
          )
        )}
        <button type="button" className={s.haupt} onClick={onFolgen}>
          Fahrt verfolgen
        </button>
      </section>
    );
  return (
    <section className={s.lage}>
      <small>Nächster Bus ab Hauptstraße</small>
      {nr ? (
        <p className={s.gross}>
          <span>{tag(nr, now)}</span> <b>{fmt(nr)} Uhr</b>
        </p>
      ) : (
        <p className={s.gross}>
          <b>Derzeit kein Betrieb</b>
        </p>
      )}
      {nr && (
        <button type="button" className={s.haupt} onClick={onBeispiel}>
          <IPlay /> Beispielfahrt ansehen
        </button>
      )}
    </section>
  );
}

export function Start({ bus, now, recent, onHalt, onAbfahrt, onFolgen, onBeispiel }: { bus: BusPos | null; now: number; recent: string[]; onHalt: (id: string) => void; onAbfahrt: (halt: string, d: Departure) => void; onFolgen: () => void; onBeispiel: () => void }) {
  const [query, setQuery] = useState("");
  const [geo, setGeo] = useState<"idle" | "busy" | "fail">("idle");
  const treffer = useMemo(() => {
    const k = norm(query);
    if (!k) return [];
    const worte = k.split(" ");
    return STOP_LIST.filter((x) => worte.every((w) => norm(x.name).includes(w))).slice(0, 7);
  }, [query]);
  const minute = Math.floor(now / 60_000);
  const schnell = useMemo(() => (recent.length ? recent : QUICK).map((id) => ({ id, d: nextDepartures(id, minute * 60_000, 1)[0] })), [recent, minute]);
  const tafel = useMemo(() => nextDepartures(START, minute * 60_000, 5), [minute]);

  const naehe = () => {
    if (!navigator.geolocation) return setGeo("fail");
    setGeo("busy");
    navigator.geolocation.getCurrentPosition(
      ({ coords: c }) => {
        const k = Math.cos((c.latitude * Math.PI) / 180), d = (x: { lat: number; lon: number }) => (x.lat - c.latitude) ** 2 + ((x.lon - c.longitude) * k) ** 2;
        setGeo("idle");
        onHalt(STOP_LIST.reduce((a, b) => (d(b) < d(a) ? b : a)).id);
      },
      () => setGeo("fail"),
      { enableHighAccuracy: false, timeout: 8000, maximumAge: 120_000 },
    );
  };

  return (
    <>
      <Lage bus={bus} now={now} onFolgen={onFolgen} onBeispiel={onBeispiel} />
      <section className={s.block}>
        <h2>
          <label htmlFor="suche">Wo steigen Sie ein?</label>
        </h2>
        <div className={s.suche}>
          <ISearch />
          <input id="suche" name="haltestelle" type="search" inputMode="search" autoComplete="off" spellCheck={false} placeholder="Haltestelle suchen" value={query} onChange={(e) => setQuery(e.target.value)} />
        </div>
        {query ? (
          treffer.length ? (
            <ul className={s.liste}>
              {treffer.map((x) => (
                <li key={x.id}>
                  <button type="button" onClick={() => onHalt(x.id)}>
                    <span>{umbruch(x.name)}</span>
                    <IChevron />
                  </button>
                </li>
              ))}
            </ul>
          ) : (
            <p className={s.hinweis}>Diese Haltestelle gibt es beim Bürgerbus nicht. Versuchen Sie es mit der Straße.</p>
          )
        ) : (
          <>
            <button type="button" className={s.neben} onClick={naehe} disabled={geo === "busy"}>
              <IPin /> {geo === "busy" ? "Standort wird gesucht" : "Haltestelle in meiner Nähe"}
            </button>
            {geo === "fail" && <p className={s.hinweis}>Ihr Standort ist nicht verfügbar. Bitte tippen Sie die Haltestelle ein.</p>}
            <h3 className={s.klein}>{recent.length ? "Zuletzt gewählt" : "Häufig gewählt"}</h3>
            <ul className={s.liste}>
              {schnell.map(({ id, d }) => (
                <li key={id}>
                  <button type="button" onClick={() => onHalt(id)}>
                    <span>{umbruch(STOPS[id].name)}</span>
                    {d && (
                      <small>
                        {tag(d.dep, now) !== "Heute" && `${tag(d.dep, now).split(",")[0]} `}
                        <b>{fmt(d.dep)}</b>
                      </small>
                    )}
                    <IChevron />
                  </button>
                </li>
              ))}
            </ul>
          </>
        )}
      </section>
      {!query && (
        <section className={s.block}>
          <h2>Abfahrten ab Hauptstraße</h2>
          <Tafel deps={tafel} now={now} onWahl={(d) => onAbfahrt(START, d)} />
        </section>
      )}
    </>
  );
}

/** Auf der Karte angetippte Haltestelle: Name und nächste Abfahrt, mehr auf Wunsch */
export function HaltKarte({ id, now, onZu, onAbfahrt, onAlle }: { id: string; now: number; onZu: () => void; onAbfahrt: (halt: string, d: Departure) => void; onAlle: () => void }) {
  const d = nextDepartures(id, now, 1)[0];
  return (
    <>
      <div className={s.fahrtKopf}>
        <div>
          <h1>{umbruch(STOPS[id].name)}</h1>
          {d ? (
            <p className={s.naechsteAb}>
              <b>
                {tag(d.dep, now)}, {fmt(d.dep)} Uhr
              </b>{" "}
              {inMin(d.dep, now)}
            </p>
          ) : (
            <p>In den nächsten Tagen kein Halt.</p>
          )}
        </div>
        {d && <LinienNr linie={d.linie} />}
        <button type="button" className={s.zu} onClick={onZu} aria-label="Haltestelle schließen">
          ×
        </button>
      </div>
      <div className={s.paar}>
        {d && (
          <button type="button" className={s.haupt} onClick={() => onAbfahrt(id, d)}>
            {now >= d.trip.start ? "Bus verfolgen" : "Fahrt ansehen"}
          </button>
        )}
        <button type="button" className={s.neben} onClick={onAlle}>
          Alle Abfahrten
        </button>
      </div>
    </>
  );
}

export function Haltestelle({ id, now, onZurueck, onAbfahrt }: { id: string; now: number; onZurueck: () => void; onAbfahrt: (halt: string, d: Departure) => void }) {
  const [mehr, setMehr] = useState(false);
  const minute = Math.floor(now / 60_000);
  const deps = useMemo(() => nextDepartures(id, minute * 60_000, mehr ? 12 : 4), [id, minute, mehr]);
  const [erste, ...rest] = deps;
  return (
    <>
      <div className={s.kopfzeile}>
        <button type="button" className={s.zurueck} onClick={onZurueck}>
          <IChevron /> Zurück
        </button>
        <h1>
          <span className={s.h} aria-hidden="true">
            H
          </span>
          {umbruch(STOPS[id].name)}
        </h1>
      </div>
      {erste ? (
        <section className={s.lage}>
          <small>Nächste Abfahrt</small>
          <p className={s.gross}>
            <span>{inMin(erste.dep, now) || tag(erste.dep, now)}</span> <b>{fmt(erste.dep)} Uhr</b>
          </p>
          <p className={s.richtung}>
            <LinienNr linie={erste.linie} /> {LINE[erste.linie].name}
          </p>
          <button type="button" className={s.haupt} onClick={() => onAbfahrt(id, erste)}>
            {now >= erste.trip.start ? "Bus live verfolgen" : "Fahrt ansehen"}
          </button>
        </section>
      ) : (
        <p className={s.hinweis}>In den nächsten Tagen hält der Bürgerbus hier nicht.</p>
      )}
      {rest.length > 0 && (
        <section className={s.block}>
          <h2>Spätere Abfahrten</h2>
          <Tafel deps={rest} now={now} onWahl={(d) => onAbfahrt(id, d)} />
          {!mehr && (
            <button type="button" className={s.neben} onClick={() => setMehr(true)}>
              Weitere Abfahrten zeigen
            </button>
          )}
        </section>
      )}
      {STOPS[id].approx && <p className={s.hinweis}>Die Lage dieser Haltestelle ist auf der Karte ungefähr eingezeichnet.</p>}
    </>
  );
}
