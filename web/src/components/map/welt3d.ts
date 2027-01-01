// Schnittstelle der 3D-Welt (statisches Modul public/region3d/js/region.js, Quelle: Projekt region-3d)
import type * as THREE from "three";
export interface RegionWetter {
  temp: number;
  wind: number;
  quelle: string;
}
export interface RegionFahrzeug {
  id: string;
  lat: number;
  lon: number;
  kurs: number;
  modell?: (T: typeof THREE) => THREE.Group;
  /** Farbe, in der das Fahrzeug durch Häuser scheint */
  geist?: number;
}
/** Licht und Wetter zum Ansehen, unabhängig vom echten Wetter */
export type Stimmung = "sonne" | "abend" | "regennacht";
export interface Region {
  start(): Promise<Region>;
  ende(): void;
  pause(an: boolean): void;
  versatz(r: { top: number; bottom: number; left: number; right: number }): void;
  fasse(punkte: [number, number][], o?: { neigung?: number; richtung?: number; max?: number }): void;
  /** Strecken als helle Fahrbahn hervorheben */
  routen(l: [number, number][][]): void;
  /** Straßennamen über der Karte; meide: belegte Stellen [x, y, halbe Breite, halbe Höhe] */
  strassennamen(ebene: HTMLElement, o: { klasse: string; meide?: () => [number, number, number, number][] }): Promise<void>;
  flieg(o: { lat?: number; lon?: number; abstand?: number; neigung?: number; richtung?: number }): void;
  fahrzeuge(l: RegionFahrzeug[]): void;
  lokal(lat: number, lon: number): [number, number];
  boden(x: number, z: number): number;
  projiziere(x: number, y: number, z: number, v: THREE.Vector3): THREE.Vector3;
  lageText(): string;
  beiBild?: (dt: number) => void;
  folgt: string | null;
  /** Schönwetter-Ansicht: heller Spätsommernachmittag statt echter Uhrzeit und echtem Wetter */
  schoen: boolean | Stimmung;
  /** echtes Wetter, unabhängig von der Ansicht */
  echt?: RegionWetter;
  wetter: { fehler?: string; messung?: { temp?: { station: string; km: number } } };
  kam: THREE.PerspectiveCamera;
  linien: { setze(l: { coords: [number, number][]; color: string; width?: number; opacity?: number }[]): void };
  beiVerlust?: () => void;
  verkehr: { minPx: number };
  /** nahe Kamera am verfolgten Fahrzeug, null = Drohne */
  blick?: "hinterher" | "vorn" | null;
  steuer: { gleite(o: { d?: number; neig?: number; gier?: number }, sekunden?: number): void; wach(): void; zoom(f: number): void; frei: unknown; z: { d: number; neig: number }; i: { d: number; neig: number } };
}
export interface RegionModul {
  Region: {
    modell(url: string, o: { laenge?: number; drehung?: number; nach?: (szene: THREE.Object3D, T: typeof THREE) => object; ersatz?: (T: typeof THREE) => THREE.Group }): (T: typeof THREE) => THREE.Group;
  } & (new (c: HTMLCanvasElement, o?: { pfad?: string; guete?: string | null; melde?: (name: string, anteil: number) => void }) => Region);
}
