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
}
export interface Region {
  start(): Promise<Region>;
  ende(): void;
  pause(an: boolean): void;
  versatz(r: { top: number; bottom: number; left: number; right: number }): void;
  fasse(punkte: [number, number][], o?: { neigung?: number; richtung?: number; max?: number }): void;
  fahrzeuge(l: RegionFahrzeug[]): void;
  lokal(lat: number, lon: number): [number, number];
  boden(x: number, z: number): number;
  projiziere(x: number, y: number, z: number, v: THREE.Vector3): THREE.Vector3;
  lageText(): string;
  beiBild?: (dt: number) => void;
  folgt: string | null;
  tageslicht: boolean;
  nacht: number;
  w?: RegionWetter;
  wetter: { fehler?: string; messung?: { temp?: { station: string; km: number } } };
  kam: THREE.PerspectiveCamera;
  linien: { setze(l: { coords: [number, number][]; color: string; width?: number; opacity?: number }[]): void };
  steuer: { wach(): void; zoom(f: number): void; frei: unknown; z: { d: number; neig: number }; i: { d: number; neig: number } };
}
export interface RegionModul {
  Region: new (c: HTMLCanvasElement, o?: { pfad?: string; guete?: string | null; melde?: (name: string, anteil: number) => void }) => Region;
}
