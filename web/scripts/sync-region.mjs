// Übernimmt die 3D-Welt aus dem Nachbarprojekt region-3d nach public/region3d (statische Dateien, nicht im Repo).
// Jede Fassung liegt in einem eigenen Ordner (Prüfsumme): So mischt kein Browser neue Programme mit alten, noch gespeicherten Daten.
// Fehlt das Projekt (z. B. Cloud-Sitzung), bleibt eine vorhandene Kopie bestehen; ohne Kopie blendet die App „3D“ aus.
import { createHash } from "node:crypto";
import { existsSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { klone } from "./klone.mjs";
const web = join(dirname(fileURLToPath(import.meta.url)), "..");
const src = join(web, "../../region-3d/web"), dst = join(web, "public/region3d");
const TEILE = ["js", "vendor", "daten"];
const nimm = (p) => !p.includes(join("vendor", "maplibre")) && !p.endsWith(".DS_Store"); // MapLibre bringt die App selbst mit
if (existsSync(join(src, "js/region.js"))) {
  const h = createHash("sha256");
  for (const d of TEILE)
    for (const f of readdirSync(join(src, d), { recursive: true, withFileTypes: true }).filter((f) => f.isFile()).map((f) => join(f.parentPath, f.name)).filter(nimm).sort()) h.update(f.slice(src.length)).update(readFileSync(f));
  const ziel = join(dst, h.digest("hex").slice(0, 10));
  rmSync(dst, { recursive: true, force: true });
  mkdirSync(ziel, { recursive: true });
  for (const d of TEILE) {
    klone(join(src, d), join(ziel, d));
    rmSync(join(ziel, d, "maplibre"), { recursive: true, force: true });
  }
  console.log(`region-3d → ${ziel.slice(web.length + 1)}`);
} else console.log(existsSync(dst) ? "region-3d nicht gefunden, vorhandene Kopie bleibt" : "region-3d nicht gefunden, App ohne 3D-Ansicht");
const fassung = existsSync(dst) ? (readdirSync(dst).find((d) => existsSync(join(dst, d, "js/region.js"))) ?? "") : "";
mkdirSync(join(web, "src/data"), { recursive: true });
writeFileSync(join(web, "src/data/region3d.json"), JSON.stringify({ da: Boolean(fassung), fassung }) + "\n");
