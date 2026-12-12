// Hand in the entry (Node 22, standard library only). Copies game/ and screenshots/ beside this
// file into $MAKEFUN_OUTPUT_DIR (or /output), then writes dossier.json with the vendored make.fun
// library. Two runs write identical bytes; no network, clock or randomness is used. When
// screenshots/ is missing the copy still runs and the reason is printed instead of thrown.
//
//   mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts

import { copyFileSync, existsSync, mkdirSync, readdirSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { extname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier, DossierError, type DossierCaps } from './vendor/makefun-game.ts';

const here = fileURLToPath(new URL('.', import.meta.url));
const out = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';
const gameDir = join(here, 'game');
const shotsDir = join(here, 'screenshots');
const outGame = join(out, 'game');
const outShots = join(out, 'screenshots');

const caps: DossierCaps = {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
  game_path_max_bytes: 1000,
};

if (!existsSync(join(gameDir, 'index.html'))) {
  console.error(`no game/index.html beside ${import.meta.url}: nothing to hand in`);
  process.exit(1);
}

// Clear only what is inside the output directory: in the grader /output is a mount point, and an
// empty one anyway, so it cannot and need not be removed or recreated.
if (existsSync(out)) {
  for (const entry of readdirSync(out)) {
    rmSync(join(out, entry), { recursive: true, force: true });
  }
}
mkdirSync(out, { recursive: true });

function copyTree(from: string, to: string): number {
  let count = 0;
  mkdirSync(to, { recursive: true });
  for (const entry of readdirSync(from, { withFileTypes: true }).sort((a, b) => (a.name < b.name ? -1 : a.name > b.name ? 1 : 0))) {
    const src = join(from, entry.name);
    const dst = join(to, entry.name);
    if (entry.isDirectory()) {
      count += copyTree(src, dst);
    } else if (entry.isFile()) {
      copyFileSync(src, dst);
      count += 1;
    }
  }
  return count;
}

const gameFiles = copyTree(gameDir, outGame);
console.log(`game: ${gameFiles} files -> ${outGame}`);

let shotFiles = 0;
if (existsSync(shotsDir) && statSync(shotsDir).isDirectory()) {
  shotFiles = copyTree(shotsDir, outShots);
  console.log(`screenshots: ${shotFiles} files -> ${outShots}`);
} else {
  // A missing screenshots/ should not stop the hand-in copy; make an empty directory so the
  // dossier step can still report the exact reason.
  mkdirSync(outShots, { recursive: true });
  console.log('screenshots/: missing beside main.ts, copied an empty folder');
}

try {
  const dossier = buildDossier(out, caps);
  writeFileSync(join(out, 'dossier.json'), dossier);
  console.log(`wrote ${join(out, 'dossier.json')} (${dossier.length} bytes)`);
  for (const name of readdirSync(outShots).sort()) {
    if (['.jpg', '.jpeg', '.png'].includes(extname(name).toLowerCase())) {
      console.log(`  ${name}: ${statSync(join(outShots, name)).size} bytes`);
    }
  }
} catch (err) {
  if (!(err instanceof DossierError)) throw err;
  console.error(`dossier refused: ${err.message}`);
  console.error('the copied game/ is still in place; add 3 or 4 screenshots and run again');
  process.exitCode = 1;
}
