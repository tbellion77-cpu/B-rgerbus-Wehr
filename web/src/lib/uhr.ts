// Uhr der App: normalerweise die echte Zeit, in der Beispielfahrt eine schnellere Zeit ab Beginn der nächsten Runde.
import { nextRoundStart } from "./fahrplan";

export const TEMPO = 4;
let takt = TEMPO;
let sim: { echt: number; start: number } | null = null;
export const jetzt = () => (sim ? sim.start + (Date.now() - sim.echt) * takt : Date.now());
export function starteBeispiel() {
  const start = nextRoundStart(Date.now());
  sim = start ? { echt: Date.now(), start } : null;
  return !!sim;
}
/** Zeitraffer ändern, ohne dass die Uhr springt (nah am Bus langsamer) */
export function setzeTempo(t: number) {
  if (sim) sim = { echt: Date.now(), start: jetzt() };
  takt = t;
}
export const beendeBeispiel = () => {
  sim = null;
};
