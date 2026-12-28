"use client";

// Infofeld über der Karte: am Griff ziehen oder antippen verkleinert es, damit mehr Karte zu sehen ist.
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { auslauf, federe, gummi, type Feder } from "@/lib/feder";
import s from "./page.module.css";

export default function Infofeld({ kopf, children, onHoehe }: { kopf: React.ReactNode; children: React.ReactNode; onHoehe: (px: number) => void }) {
  const feld = useRef<HTMLElement>(null), oben = useRef<HTMLDivElement>(null);
  const [klein, setKlein] = useState(false);
  const f = useRef<Feder>({ wert: 0, tempo: 0 });
  const halt = useRef<() => void>(() => {});
  const zug = useRef<{ y0: number; w0: number; spur: [number, number][]; weit: boolean } | null>(null);
  const weg = () => Math.max(0, (feld.current?.offsetHeight ?? 0) - (oben.current?.offsetHeight ?? 0) - 10);
  const zeige = (w: number) => {
    if (feld.current) feld.current.style.transform = `translate3d(0,${w}px,0)`;
  };
  const melde = useRef(onHoehe);
  melde.current = onHoehe;
  const fahre = (zu: boolean, schwung = false) => {
    halt.current();
    const ziel = zu ? weg() : 0;
    setKlein(zu);
    melde.current((feld.current?.offsetHeight ?? 0) - ziel);
    halt.current = federe(f.current, ziel, { daempfung: schwung ? 0.82 : 1, antwort: 0.36 }, zeige);
  };
  const kleinRef = useRef(klein);
  kleinRef.current = klein;

  // Inhalt ändert seine Höhe (längerer Haltestellenname): Lage und Kartenmitte nachführen
  useLayoutEffect(() => {
    if (!feld.current || typeof ResizeObserver === "undefined") return;
    const ro = new ResizeObserver(() => {
      if (zug.current) return;
      const w = kleinRef.current ? weg() : 0;
      if (Math.abs(f.current.tempo) < 1) {
        f.current.wert = w;
        zeige(w);
      }
      melde.current((feld.current?.offsetHeight ?? 0) - w);
    });
    ro.observe(feld.current);
    return () => ro.disconnect();
  }, []);
  useEffect(() => () => halt.current(), []);

  const runter = (e: React.PointerEvent) => {
    if ((e.target as HTMLElement).closest("button:not([data-griff])")) return;
    halt.current(); // laufende Bewegung sofort abfangen
    f.current.tempo = 0;
    zug.current = { y0: e.clientY, w0: f.current.wert, spur: [[e.timeStamp, e.clientY]], weit: false };
    e.currentTarget.setPointerCapture?.(e.pointerId);
  };
  const ziehe = (e: React.PointerEvent) => {
    const z = zug.current;
    if (!z) return;
    const dy = e.clientY - z.y0, max = weg();
    if (!z.weit && Math.abs(dy) < 8) return;
    z.weit = true;
    z.spur = [...z.spur.slice(-5), [e.timeStamp, e.clientY]];
    const w = z.w0 + dy;
    f.current.wert = w < 0 ? gummi(w, 300) : w > max ? max + gummi(w - max, 300) : w;
    zeige(f.current.wert);
  };
  const los = () => {
    const z = zug.current;
    zug.current = null;
    if (!z) return;
    if (!z.weit) return fahre(!klein);
    const [a, b] = [z.spur[0], z.spur[z.spur.length - 1]], dt = b[0] - a[0];
    const tempo = dt > 0 ? ((b[1] - a[1]) / dt) * 1000 : 0;
    f.current.tempo = tempo;
    fahre(f.current.wert + auslauf(tempo) > weg() / 2, Math.abs(tempo) > 250);
  };
  const abbruch = () => {
    if (!zug.current) return;
    zug.current = null;
    fahre(klein);
  };
  return (
    <section ref={feld} className={`${s.feld} ${s.zieh} ${klein ? s.eingeklappt : ""}`}>
      <div ref={oben} className={s.zugflaeche} onPointerDown={runter} onPointerMove={ziehe} onPointerUp={los} onPointerCancel={abbruch}>
        <button type="button" data-griff className={s.griff} aria-expanded={!klein} aria-label={klein ? "Haltestellen zeigen" : "Mehr Karte zeigen"} onKeyDown={(e) => (e.key === "Enter" || e.key === " ") && (e.preventDefault(), fahre(!klein))}>
          <span />
        </button>
        {kopf}
      </div>
      <div className={s.rest} aria-hidden={klein} {...(klein ? { inert: true } : {})}>
        {children}
      </div>
    </section>
  );
}
