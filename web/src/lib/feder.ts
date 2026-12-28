// Federbewegung nach Apples „Designing Fluid Interfaces“: startet am aktuellen Wert, übernimmt die Geschwindigkeit
// des Fingers und lässt sich jederzeit abfangen. Dämpfung 1 = kein Nachschwingen.
export interface Feder {
  wert: number;
  tempo: number; // px/s
}
export function federe(f: Feder, ziel: number, { daempfung = 1, antwort = 0.36 }: { daempfung?: number; antwort?: number }, bild: (wert: number) => void, fertig?: () => void) {
  if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
    f.wert = ziel;
    f.tempo = 0;
    bild(ziel);
    fertig?.();
    return () => {};
  }
  const w = (2 * Math.PI) / antwort;
  let raf = 0, alt = performance.now();
  const lauf = (t: number) => {
    let dt = Math.min((t - alt) / 1000, 0.05);
    alt = t;
    for (; dt > 0; dt -= 0.004) {
      const h = Math.min(dt, 0.004);
      f.tempo += (-w * w * (f.wert - ziel) - 2 * daempfung * w * f.tempo) * h;
      f.wert += f.tempo * h;
    }
    if (Math.abs(f.wert - ziel) < 0.4 && Math.abs(f.tempo) < 8) {
      f.wert = ziel;
      f.tempo = 0;
      bild(ziel);
      fertig?.();
      return;
    }
    bild(f.wert);
    raf = requestAnimationFrame(lauf);
  };
  raf = requestAnimationFrame(lauf);
  return () => cancelAnimationFrame(raf);
}
/** wohin ein Schwung auslaufen würde (gleiche Abklingkurve wie beim Scrollen) */
export const auslauf = (tempo: number, rate = 0.998) => ((tempo / 1000) * rate) / (1 - rate);
/** weicher Widerstand jenseits der Grenze */
export const gummi = (ueber: number, mass: number) => (ueber * mass * 0.55) / (mass + 0.55 * Math.abs(ueber));
