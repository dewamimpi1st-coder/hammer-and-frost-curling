// Hammer & Frost hand-in program (Node 22, standard library only).
//
// The playable game lives in game/ as plain static files. This program
// copies game/ and screenshots/ into the output directory named by
// MAKEFUN_OUTPUT_DIR (the grader's /output) and writes dossier.json with
// the vendored make.fun library, which summarises the screenshots and
// source outline for the judge. Paths are resolved from this file's own
// location because the grader runs it from a different working directory
// with the repository mounted read-only.

import { chmodSync, cpSync, existsSync, mkdirSync, readdirSync, statSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { buildDossier, type DossierCaps } from "./vendor/makefun-game.ts";

const repoRoot = fileURLToPath(new URL(".", import.meta.url));
const outputDir = process.env.MAKEFUN_OUTPUT_DIR ?? "/output";

function copyTree(from: string, to: string): void {
  mkdirSync(to, { recursive: true });
  cpSync(from, to, { recursive: true });
}

// Copied files inherit the read-only modes of the grader's repository
// mount, so normalise permissions afterwards: directories enterable and
// files readable by the user who collects the output.
function normaliseModes(dir: string): void {
  chmodSync(dir, 0o755);
  for (const entry of readdirSync(dir)) {
    const path = join(dir, entry);
    if (statSync(path).isDirectory()) {
      normaliseModes(path);
    } else {
      chmodSync(path, 0o644);
    }
  }
}

copyTree(join(repoRoot, "game"), join(outputDir, "game"));
if (existsSync(join(repoRoot, "screenshots"))) {
  copyTree(join(repoRoot, "screenshots"), join(outputDir, "screenshots"));
}
normaliseModes(join(outputDir, "game"));
if (existsSync(join(outputDir, "screenshots"))) {
  normaliseModes(join(outputDir, "screenshots"));
}

const caps: DossierCaps = {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
  game_path_max_bytes: 1000,
};

const dossier = buildDossier(outputDir, caps);
writeFileSync(join(outputDir, "dossier.json"), dossier);
chmodSync(join(outputDir, "dossier.json"), 0o644);
console.log("Hammer & Frost: game, screenshots and dossier written to", outputDir);
