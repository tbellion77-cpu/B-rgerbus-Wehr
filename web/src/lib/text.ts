// Zeiten und Tage in Worten, wie auf der Abfahrtstafel
import { MIN, midnight } from "./fahrplan";

export const fmt = (t: number) => new Date(t).toLocaleTimeString("de-DE", { hour: "2-digit", minute: "2-digit" });
/** „Heute“, „Morgen“ oder „Mittwoch, 30.12.“ */
export function tag(t: number, now: number) {
  const d = Math.round((midnight(t) - midnight(now)) / 86_400_000);
  if (d === 0) return "Heute";
  if (d === 1) return "Morgen";
  const x = new Date(t);
  return `${x.toLocaleDateString("de-DE", { weekday: "long" })}, ${x.toLocaleDateString("de-DE", { day: "numeric", month: "numeric" })}`;
}
/** „in 7 Min.“, nur in der nächsten Stunde */
export function inMin(t: number, now: number) {
  const m = Math.ceil((t - now) / MIN);
  return m <= 0 ? "jetzt" : m < 60 ? `in ${m} Min.` : "";
}
/** Umbruchstellen nach „/“, damit lange Haltestellennamen nicht über den Rand laufen */
export const umbruch = (n: string) => n.replace(/\//g, "/\u200b");
export const norm = (x: string) => x.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/ß/g, "ss").replace(/[^a-z0-9]+/g, " ").trim();
