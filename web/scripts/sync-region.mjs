// Übernimmt die 3D-Welt aus dem Nachbarprojekt region-3d nach public/region3d (statische Dateien, nicht im Repo).
// Fehlt das Projekt (z. B. Cloud-Sitzung), bleibt eine vorhandene Kopie bestehen; ohne Kopie blendet die App „3D“ aus.
import { constants, cpSync, existsSync, mkdirSync, rmSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
const web = join(dirname(fileURLToPath(import.meta.url)), "..");
const src = join(web, "../../region-3d/web"), dst = join(web, "public/region3d");
if (existsSync(join(src, "js/region.js"))) {
  rmSync(dst, { recursive: true, force: true });
  mkdirSync(dst, { recursive: true });
  for (const d of ["js", "vendor", "daten"]) cpSync(join(src, d), join(dst, d), { recursive: true, mode: constants.COPYFILE_FICLONE });
  console.log("region-3d → web/public/region3d");
} else console.log(existsSync(dst) ? "region-3d nicht gefunden, vorhandene Kopie bleibt" : "region-3d nicht gefunden, App ohne 3D-Ansicht");
mkdirSync(join(web, "src/data"), { recursive: true });
writeFileSync(join(web, "src/data/region3d.json"), JSON.stringify({ da: existsSync(join(dst, "js/region.js")) }) + "\n");
