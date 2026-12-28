"use client";

// Betriebszeiten, Bedienung, Darstellung, Datenschutz
import { useEffect, useState } from "react";
import { IMoon, ISun } from "@/components/Icons";
import { SERVICE_HOURS, SOURCE } from "@/lib/fahrplan";
import s from "./page.module.css";

export default function Info() {
  const [dunkel, setDunkel] = useState(false);
  useEffect(() => setDunkel(document.documentElement.dataset.theme === "dark"), []);
  const wechsel = () => {
    if (dunkel) delete document.documentElement.dataset.theme;
    else document.documentElement.dataset.theme = "dark";
    setDunkel(!dunkel);
    document.querySelector('meta[name="theme-color"]')?.setAttribute("content", dunkel ? "#f2f2f0" : "#0b0c0e");
    try {
      localStorage.setItem("bb-theme", dunkel ? "hell" : "dunkel");
    } catch {}
  };
  return (
    <section className={s.block}>
      <h1>Info</h1>
      <h2>Betriebszeiten</h2>
      <dl className={s.zeiten}>
        {SERVICE_HOURS.map((h) => (
          <div key={h.days}>
            <dt>{h.days}</dt>
            <dd>
              {h.from} bis {h.to} Uhr
            </dd>
          </div>
        ))}
      </dl>
      <p className={s.text}>Der Bürgerbus fährt nicht am Wochenende und nicht an gesetzlichen Feiertagen.</p>
      <h2>So verfolgen Sie den Bus</h2>
      <ol className={s.schritte}>
        <li>Haltestelle eintippen oder antippen.</li>
        <li>Abfahrt wählen.</li>
        <li>Ab 10 Minuten vorher sehen Sie den Bus auf der Karte.</li>
      </ol>
      <p className={s.text}>Die Position wird aus dem Fahrplan berechnet. Verspätungen sind noch nicht sichtbar.</p>
      <h2>Darstellung</h2>
      <button type="button" className={s.neben} onClick={wechsel}>
        {dunkel ? <ISun /> : <IMoon />} {dunkel ? "Helle Ansicht" : "Dunkle Ansicht"}
      </button>
      <h2>Datenschutz und Quellen</h2>
      <p className={s.recht}>
        Von Fahrgästen werden keine Daten erhoben. Ihr Standort und die zuletzt gewählten Haltestellen bleiben in Ihrem Browser. Karte: MapTiler und OpenStreetMap. 3D-Ansicht: Wetterdaten des
        Deutschen Wetterdienstes über Bright Sky. Beim Laden erhalten diese Dienste technisch bedingt Ihre IP-Adresse. {SOURCE}.
      </p>
    </section>
  );
}
