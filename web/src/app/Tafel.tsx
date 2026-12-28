// Abfahrtstafel: Uhrzeit, Linie, Ziel. Nach Tagen gruppiert, damit „morgen“ nicht in jeder Zeile steht.
import { LINE, type Departure } from "@/lib/fahrplan";
import { fmt, inMin, tag } from "@/lib/text";
import { IChevron } from "@/components/Icons";
import s from "./page.module.css";

export function LinienNr({ linie }: { linie: string }) {
  return (
    <span className={s.nr} style={{ ["--lc" as string]: LINE[linie].color }}>
      <span className={s.vor}>Linie </span>
      {linie}
    </span>
  );
}

export default function Tafel({ deps, now, onWahl }: { deps: Departure[]; now: number; onWahl: (d: Departure) => void }) {
  const tage = new Map<string, Departure[]>();
  for (const d of deps) tage.set(tag(d.dep, now), [...(tage.get(tag(d.dep, now)) ?? []), d]);
  return (
    <div className={s.tafel}>
      {[...tage].map(([t, ds]) => (
        <section key={t}>
          <h3>{t}</h3>
          <ul>
            {ds.map((d) => {
              const m = inMin(d.dep, now);
              return (
                <li key={d.key}>
                  <button type="button" onClick={() => onWahl(d)}>
                    <time>{fmt(d.dep)}</time>
                    <LinienNr linie={d.linie} />
                    <span className={s.ziel}>{LINE[d.linie].name}</span>
                    {m && <span className={s.bald}>{m}</span>}
                    <IChevron />
                  </button>
                </li>
              );
            })}
          </ul>
        </section>
      ))}
    </div>
  );
}
