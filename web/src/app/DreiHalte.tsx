// Während der Fahrt nur das Nötige: vorherige, aktuelle und nächste Haltestelle.
import { MIN, STOPS, type Trip } from "@/lib/fahrplan";
import { fmt, inMin, umbruch } from "@/lib/text";
import s from "./page.module.css";

/** Index des zuletzt erreichten Halts, -1 vor der Abfahrt */
export const hierIdx = (trip: Trip, now: number) => trip.st.filter((x) => now >= x.t).length - 1;

export default function DreiHalte({ trip, now, mein, farbe }: { trip: Trip; now: number; mein?: number; farbe: string }) {
  const h = hierIdx(trip, now), hier = Math.max(h, 0), ende = trip.st.length - 1;
  const steht = h < 0 || h === ende || now < trip.st[hier].t + 0.3 * MIN;
  const zeilen = [
    { i: hier - 1, art: s.vorher, titel: "Vorherige", info: "" },
    { i: hier, art: s.jetzt, titel: "Aktuell", info: h < 0 ? `Abfahrt ${inMin(trip.st[0].t, now)}` : h === ende ? "Endhaltestelle" : steht ? "Bus hält hier" : "gerade abgefahren" },
    { i: hier + 1, art: s.naechste, titel: "Nächste", info: hier < ende ? inMin(trip.st[hier + 1].t, now) : "" },
  ].filter((z) => z.i >= 0 && z.i <= ende);
  return (
    <ol className={`${s.drei} ${steht ? "" : s.faehrt}`} style={{ ["--lc" as string]: farbe }} aria-label="Vorherige, aktuelle und nächste Haltestelle">
      {zeilen.map((z) => (
        <li key={z.titel} className={z.art}>
          <i aria-hidden="true" />
          <div>
            <small>
              {z.titel}
              {z.info && <strong>{z.info}</strong>}
              {z.i === mein && <em>Ihr Halt</em>}
            </small>
            <b>{umbruch(STOPS[trip.st[z.i].id].name)}</b>
          </div>
          <time>{fmt(trip.st[z.i].t)}</time>
        </li>
      ))}
    </ol>
  );
}
