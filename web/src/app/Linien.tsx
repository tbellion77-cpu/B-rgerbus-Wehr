"use client";

// Die fünf Linien und der Fahrplan einer Linie mit allen Halten.
import { useMemo } from "react";
import { IChevron, IMap } from "@/components/Icons";
import { LINE, LINES, STOPS, nextDepartures, type BusPos } from "@/lib/fahrplan";
import { fmt, tag, umbruch } from "@/lib/text";
import { LinienNr } from "./Tafel";
import s from "./page.module.css";

const naechste = (linie: string, t: number) => nextDepartures(LINE[linie].stops[0].id, t, 12).find((d) => d.linie === linie && d.idx === 0);

export function Linien({ bus, now, onLinie }: { bus: BusPos | null; now: number; onLinie: (l: string) => void }) {
  const minute = Math.floor(now / 60_000);
  const n = useMemo(() => new Map(LINES.map((l) => [l.linie, naechste(l.linie, minute * 60_000)?.dep])), [minute]);
  return (
    <section className={s.block}>
      <h1>Linien</h1>
      <p className={s.text}>Alle Linien starten und enden an der Hauptstraße.</p>
      <ul className={s.linien}>
        {LINES.map((l) => {
          const t = n.get(l.linie);
          return (
            <li key={l.linie} style={{ ["--lc" as string]: l.color }}>
              <button type="button" onClick={() => onLinie(l.linie)}>
                <span className={s.nrGross}>{l.linie}</span>
                <span>
                  <b>{l.name}</b>
                  <small>{bus?.trip.linie === l.linie ? "Bus ist jetzt unterwegs" : t ? `Nächste Fahrt ${tag(t, now)} ${fmt(t)}`.replace("Fahrt Heute", "Fahrt heute").replace("Fahrt Morgen", "Fahrt morgen") : `${l.dur} Min. Fahrzeit`}</small>
                </span>
                <IChevron />
              </button>
            </li>
          );
        })}
      </ul>
    </section>
  );
}

export function Linie({ linie, bus, now, onZurueck, onHalt, onKarte }: { linie: string; bus: BusPos | null; now: number; onZurueck: () => void; onHalt: (id: string) => void; onKarte?: () => void }) {
  const l = LINE[linie], faehrt = bus?.trip.linie === linie;
  const trip = faehrt ? bus.trip : naechste(linie, now)?.trip;
  return (
    <>
      <div className={s.kopfzeile}>
        <button type="button" className={s.zurueck} onClick={onZurueck}>
          <IChevron /> Alle Linien
        </button>
        <h1>
          <LinienNr linie={linie} /> {l.name}
        </h1>
        {trip && <p className={s.text}>{faehrt ? "Laufende Fahrt" : `${tag(trip.start, now)}, ${fmt(trip.start)} bis ${fmt(trip.end)} Uhr`}</p>}
      </div>
      {onKarte && (
        <button type="button" className={s.neben} onClick={onKarte}>
          <IMap /> Auf der Karte zeigen
        </button>
      )}
      <ol className={s.perlen} style={{ ["--lc" as string]: l.color }}>
        {l.stops.map((x, i) => (
          <li key={`${x.id}-${i}`} className={trip && trip.st[i].t < now ? s.vorbei : ""}>
            <button type="button" onClick={() => onHalt(x.id)}>
              <time>{trip ? fmt(trip.st[i].t) : ""}</time>
              <i aria-hidden="true" />
              <span>{umbruch(STOPS[x.id].name)}</span>
            </button>
          </li>
        ))}
      </ol>
    </>
  );
}
