// Neon Strikers FC — hand-in program for the make.fun soccer bounty.
//
// The game itself is the plain static site in game/ (open game/index.html in
// a desktop browser and it plays offline: ES modules, canvas, WebAudio
// synthesis, no library and no network request). This program is only the
// courier: it copies game/ and screenshots/ from beside this file into the
// output directory (/output in the grader, or MAKEFUN_OUTPUT_DIR locally)
// and asks the vendored make.fun library to summarise that output into
// dossier.json, the document the judge reads.
//
// Local check:
//   mkdir -p /tmp/soccer-out
//   MAKEFUN_OUTPUT_DIR=/tmp/soccer-out node main.ts
// then inspect /tmp/soccer-out/dossier.json. Serve the game itself with
// `node serve.ts` and open the printed local address in a browser.

import { cpSync, existsSync, mkdirSync, readdirSync, statSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier, DossierError, type DossierCaps } from './vendor/makefun-game.ts';

const here = fileURLToPath(new URL('.', import.meta.url));
const out = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';

// The caps mirror the scorer's own limits: at most four screenshots of at
// most 256 KiB each, a bounded game tree, and a text budget for the source
// the dossier embeds. Keeping them explicit here means a local run refuses
// exactly what the grader would refuse, before anything is submitted.
const caps: DossierCaps = {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
  game_path_max_bytes: 1000,
};

function copyTree(name: string): void {
  const from = join(here, name);
  if (!existsSync(from)) {
    throw new Error(`missing ${name}/ beside main.ts — the entry is incomplete`);
  }
  cpSync(from, join(out, name), { recursive: true });
}

// Pre-flight the screenshots ourselves so a refusal names the exact file
// and its size, instead of leaving the builder to guess which of the four
// shots broke the 256 KiB cap or whether the cover shot is present at all.
function checkScreenshots(): void {
  const dir = join(here, 'screenshots');
  const shots = existsSync(dir)
    ? readdirSync(dir).filter((f) => /\.(png|jpe?g)$/i.test(f)).sort()
    : [];
  if (shots.length < 3 || shots.length > 4) {
    throw new Error(`screenshots/ must hold 3 or 4 PNG/JPEG shots, found ${shots.length}`);
  }
  for (const shot of shots) {
    const bytes = statSync(join(dir, shot)).size;
    if (bytes > caps.screenshots!.max_bytes!) {
      throw new Error(`screenshots/${shot} is ${bytes} bytes, over the 262144-byte cap`);
    }
    console.log(`  screenshot ${shot} (${bytes} bytes)`);
  }
  console.log(`  cover shot: ${shots[0]}`);
}

mkdirSync(out, { recursive: true });
copyTree('game');
copyTree('screenshots');
checkScreenshots();

try {
  const dossier = buildDossier(out, caps);
  writeFileSync(join(out, 'dossier.json'), dossier);
  console.log(`Neon Strikers FC handed in: game/, screenshots/ and dossier.json (${dossier.length} bytes) in ${out}`);
} catch (err) {
  if (err instanceof DossierError) {
    console.error(`dossier refused: ${err.message}`);
    console.error('Fix the named file (usually an oversized screenshot) and run again.');
    process.exitCode = 1;
  } else {
    throw err;
  }
}
