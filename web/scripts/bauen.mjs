// Baut die App nach out/. Die große 3D-Welt (rund 85 MB) wird nicht von Next kopiert, sondern danach platzsparend geklont (APFS).
import { spawnSync } from "node:child_process";
import { existsSync, renameSync, rmSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { klone } from "./klone.mjs";
const web = join(dirname(fileURLToPath(import.meta.url)), ".."), welt = join(web, "public/region3d"), weg = join(web, ".region3d");
rmSync(join(web, "out"), { recursive: true, force: true });
const da = existsSync(welt);
if (da) {
  rmSync(weg, { recursive: true, force: true }); // Rest eines abgebrochenen Laufs, public/region3d ist neuer
  renameSync(welt, weg);
}
let code = 1;
try {
  code = spawnSync("npx", ["next", "build"], { cwd: web, stdio: "inherit" }).status ?? 1;
} finally {
  if (da) renameSync(weg, welt);
}
if (!code && da) klone(welt, join(web, "out/region3d"));
process.exit(code);
