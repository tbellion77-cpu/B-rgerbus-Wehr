// Antippen auf der Karte, gemeinsam für flache Karte und 3D-Welt

/** Antippbares Ziel an Bildschirmposition x/y mit Fangradius r */
export interface Ziel {
  x: number;
  y: number;
  r: number;
  tu: () => void;
}
/** nächstes Ziel im Fangradius; so trifft man auch die kleinen Punkte der Übersicht */
export function naechstes(x: number, y: number, ziele: Ziel[]): Ziel | null {
  let best: Ziel | null = null, d = Infinity;
  for (const z of ziele) {
    const e = Math.hypot(z.x - x, z.y - y);
    if (e <= z.r && e < d) [best, d] = [z, e];
  }
  return best;
}
