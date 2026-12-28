#!/usr/bin/env node
/**
 * Ejercicios 3D propios (los que TalktoFit no trae), hechos con su mismo motor.
 *
 * Los movimientos están en scripts/exercise-3d-motions/t_reset*.py. Para regenerarlos:
 *   1. git clone de talktofit-3d-exercises (tag v2.2.4) en <gen>
 *   2. copiar exercise-3d-motions/*.py a <gen>/motions/sets/
 *   3. en <gen>/motions: python build.py rf-<id> …   (los ids están en data/exercise-3d-own-catalog.json)
 *   4. TALKTOFIT_DIR=<clon limpio> TALKTOFIT_GEN_DIR=<gen> node scripts/import-own-exercise-3d.mjs
 *
 * Este script junta el catálogo (data/exercise-3d-own-catalog.json) y los archivos
 * nuevos (data/media-cache/exercise-3d-own, gitignored; los sube seed-talktofit.mjs).
 */
import { copyFileSync, existsSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const source = process.env.TALKTOFIT_DIR;
const gen = process.env.TALKTOFIT_GEN_DIR;
if (!source || !gen || !existsSync(join(gen, 'data/clips'))) { console.error('Faltan TALKTOFIT_DIR y TALKTOFIT_GEN_DIR'); process.exit(1); }
const out = join(here, 'data/media-cache/exercise-3d-own');

const catalog = JSON.parse(readFileSync(join(gen, 'data/catalog.json'), 'utf8')).filter((item) => item.id.startsWith('rf-'));
const map = JSON.parse(readFileSync(join(here, 'data/talktofit-map.json'), 'utf8'));
const have = new Set(catalog.map((item) => item.id));
const absent = [...new Set(Object.values(map))].filter((id) => id.startsWith('rf-') && !have.has(id));
if (absent.length > 0) { console.error(`Sin construir: ${absent.join(', ')}`); process.exit(1); }

function header(file) {
  const raw = readFileSync(file);
  return JSON.parse(raw.subarray(8, raw.readUInt32LE(4)).toString('utf8'));
}

/** Igual byte a byte, o distinto solo en el signo de un cero (-0 y 0 son el mismo punto). */
function sameFile(a, b) {
  if (a.equals(b)) return true;
  if (a.length !== b.length || a.length % 4 !== 0) return false;
  for (let i = 0; i < a.length; i += 4) {
    if (a.compare(b, i, i + 4, i, i + 4) === 0) continue;
    if (a.readFloatLE(i) !== 0 || b.readFloatLE(i) !== 0) return false;
  }
  return true;
}

for (const dir of ['clips', 'equipment']) { rmSync(join(out, dir), { recursive: true, force: true }); mkdirSync(join(out, dir), { recursive: true }); }
const equipment = new Set();
for (const { id } of catalog) {
  for (const sex of ['male', 'female']) {
    const file = join(gen, 'data/clips', `${id}-${sex}.bin`);
    const h = header(file);
    for (const name of [h.stationary, h.prop, ...(h.pieces ?? []).map((piece) => piece[0]), ...(h.rigid ?? [])]) if (name) equipment.add(name);
    copyFileSync(file, join(out, 'clips', `${id}-${sex}.bin`));
  }
}
let added = 0;
for (const name of equipment) {
  for (const ext of ['bin', 'json']) {
    const original = join(source, 'data/equipment', `${name}.${ext}`);
    const built = join(gen, 'data/equipment', `${name}.${ext}`);
    if (existsSync(original)) {
      if (!sameFile(readFileSync(original), readFileSync(built))) throw new Error(`${name}.${ext} no coincide con el original`);
    } else { copyFileSync(built, join(out, 'equipment', `${name}.${ext}`)); added += 1; }
  }
}
writeFileSync(join(here, 'data/exercise-3d-own-catalog.json'), `${JSON.stringify(catalog)}\n`);
console.log(`✓ ${catalog.length} ejercicios propios, ${readdirSync(join(out, 'clips')).length} clips, ${added} archivos de equipo nuevos (de ${equipment.size} piezas)`);
