// Ordner kopieren; auf dem Mac als APFS-Klon, der keinen zusätzlichen Platz braucht (cpSync von Node klont nicht).
import { spawnSync } from "node:child_process";
import { cpSync } from "node:fs";
export function klone(von, nach) {
  if (process.platform === "darwin" && spawnSync("cp", ["-Rc", von, nach]).status === 0) return;
  cpSync(von, nach, { recursive: true });
}
