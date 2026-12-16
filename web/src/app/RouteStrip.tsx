"use client";

// Fahrtverlauf als waagerechtes Band im Info-Fenster: alle Halte der Fahrt mit Uhrzeit,
// Position des Busses und Ihr Halt. Scrollt von selbst zum Bus bzw. zu Ihrem Halt.
import { useEffect, useRef } from "react";
import { STOPS, type Trip } from "@/lib/fahrplan";
import s from "./RouteStrip.module.css";

const fmt = (t: number) => new Date(t).toLocaleTimeString("de-DE", { hour: "2-digit", minute: "2-digit" });

export default function RouteStrip({ trip, mine, here, color }: { trip: Trip; mine: number; here: number; color: string }) {
  const box = useRef<HTMLOListElement>(null);
  const focus = here >= 0 ? here : mine;

  useEffect(() => {
    const ol = box.current;
    const li = ol?.children[focus] as HTMLElement | undefined;
    if (!ol || !li) return;
    // Ziel etwa ins linke Drittel rücken, damit man sieht, was danach kommt
    ol.scrollTo({ left: Math.max(0, li.offsetLeft - ol.clientWidth / 3), behavior: "smooth" });
  }, [focus, trip.key]);

  return (
    <ol ref={box} className={s.strip} style={{ ["--lc" as string]: color }} data-nodrag aria-label="Fahrtverlauf">
      {trip.st.map((x, i) => (
        <li key={`${x.id}-${i}`} className={`${i < here ? s.past : ""} ${i === here ? s.here : ""} ${i === mine ? s.mine : ""}`} aria-current={i === mine ? "location" : undefined}>
          <span className={s.track} aria-hidden="true">
            <i />
          </span>
          <time>{fmt(x.t)}</time>
          <span className={s.name}>{STOPS[x.id].name}</span>
          {i === mine && <em>Ihr Halt</em>}
          {i === here && <em className={s.bus}>Bus</em>}
        </li>
      ))}
    </ol>
  );
}
