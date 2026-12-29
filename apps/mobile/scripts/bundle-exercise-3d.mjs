#!/usr/bin/env node
/**
 * Trae adentro de la app lo que comparten los ejercicios 3D, para que no haya que bajarlo:
 * todas las miniaturas, los cuerpos y el equipamiento más usado. Los movimientos (130 MB
 * por sexo) se siguen bajando y guardando a medida que hacen falta.
 *
 *   node scripts/bundle-exercise-3d.mjs
 *
 * Correrlo al sumar ejercicios o cambiar de versión. Salida: assets/exercise3d y
 * src/generated/exercise3dAssets.ts. Los binarios van con extensión .db porque Metro ya la
 * trata como archivo suelto, sin tocar su configuración.
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

/** Equipamiento que entra: el que usan al menos tantos ejercicios y no pesa más que esto. */
const MIN_USES = 5;
const MAX_BYTES = 400 * 1024;

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const version = /EXERCISE_3D_VERSION = '([^']+)'/.exec(fs.readFileSync(path.resolve(root, '../../packages/shared/src/training/exercise3d.ts'), 'utf8'))[1];
const env = Object.fromEntries(fs.readFileSync(path.join(root, '.env'), 'utf8').split(/\r?\n/).map((line) => line.split(/=(.*)/s).slice(0, 2)));
const url = env.EXPO_PUBLIC_SUPABASE_URL;
const base = `${url}/storage/v1/object/public/exercise-media/talktofit/${version}`;
const out = path.join(root, 'assets/exercise3d');

async function get(file, headers) {
  for (let attempt = 1; ; attempt += 1) {
    try {
      const response = await fetch(`${base}/${file}`, { headers });
      // Storage contesta 400 cuando el archivo no existe.
      if (response.status === 400 || response.status === 404) return null;
      if (!response.ok) throw new Error(`${response.status} ${file}`);
      return Buffer.from(await response.arrayBuffer());
    } catch (error) {
      if (attempt === 4) throw error;
    }
  }
}
async function each(list, run) {
  const queue = [...list];
  await Promise.all(Array.from({ length: 24 }, async () => { while (queue.length > 0) await run(queue.shift()); }));
}
async function save(name, file) {
  const target = path.join(out, name);
  if (!fs.existsSync(target)) {
    const bytes = await get(file);
    if (!bytes) return 0;
    fs.writeFileSync(target, bytes);
  }
  return fs.statSync(target).size;
}

const catalog = ['talktofit-catalog.json', 'exercise-3d-own-catalog.json'].flatMap((name) => JSON.parse(fs.readFileSync(path.join(root, 'scripts/data', name), 'utf8')));
const candidates = [...new Set(catalog.map((item) => item.id))].sort();
for (const dir of ['thumbs', 'files']) fs.mkdirSync(path.join(out, dir), { recursive: true });

// El encabezado de cada movimiento dice qué cuerpo y qué equipamiento usa.
const needs = {};
await each(candidates, async (id) => {
  // El catálogo conserva ejercicios que ya no se usan.
  if (!(await save(`thumbs/${id}.webp`, `thumbs/${id}.webp`))) return;
  const head = await get(`clips/${id}-male.bin`, { range: 'bytes=0-65535' });
  const header = JSON.parse(head.subarray(8, head.readUInt32LE(4)).toString('utf8'));
  const equipment = [header.prop, header.stationary, ...(header.pieces ?? []).map(([name]) => name), ...(header.rigid ?? [])];
  needs[id] = [header.rig.replace(/-male$/, ''), ...new Set(equipment.filter(Boolean))];
});
const ids = Object.keys(needs).sort();

const uses = new Map();
for (const [, ...equipment] of Object.values(needs)) for (const name of equipment) uses.set(name, (uses.get(name) ?? 0) + 1);
const rigs = [...new Set(Object.values(needs).map(([rig]) => rig))].sort();
const files = {};
const headers = {};
const add = async (file, limit = Infinity) => {
  const name = `files/${file.replace('/', '-').replace(/\.\w+$/, '')}.db`;
  const size = await save(name, file);
  if (!size) throw new Error(`Falta ${file}`);
  if (size > limit) { fs.rmSync(path.join(out, name)); return false; }
  files[file] = name;
  return true;
};
const pair = async (file, limit) => { if (await add(`${file}.bin`, limit)) headers[`${file}.json`] = JSON.stringify(JSON.parse((await get(`${file}.json`)).toString('utf8'))); };
await Promise.all(['male', 'female'].flatMap((sex) => [add(`skins/${sex}.jpg`), ...rigs.map((rig) => pair(`rigs/${rig}-${sex}`))]));
await Promise.all([...uses].filter(([, count]) => count >= MIN_USES).map(([name]) => pair(`equipment/${name}`, MAX_BYTES)));

// Lo que ya no se usa no tiene que quedar en la app.
const wanted = new Set([...ids.map((id) => `thumbs/${id}.webp`), ...Object.values(files)]);
for (const dir of ['thumbs', 'files']) for (const name of fs.readdirSync(path.join(out, dir))) if (!wanted.has(`${dir}/${name}`)) fs.rmSync(path.join(out, dir, name));

const entries = (object, value) => Object.keys(object).sort().map((key) => `  '${key}': ${value(object[key], key)},`).join('\n');
const load = (name) => `() => require('../../assets/exercise3d/${name}') as number`;
fs.writeFileSync(path.join(root, 'src/generated/exercise3dAssets.ts'), `/** Generado por scripts/bundle-exercise-3d.mjs — no editar a mano. */
export const BUNDLED_3D_VERSION = '${version}';

export const THUMBS: Record<string, (() => number) | undefined> = {
${entries(Object.fromEntries(ids.map((id) => [id, id])), (id) => load(`thumbs/${id}.webp`))}
};

/** Cuerpos y equipamiento, por su ruta en Storage. */
export const FILES: Record<string, (() => number) | undefined> = {
${entries(files, load)}
};

/** Encabezados (JSON) de esos archivos. */
export const HEADERS: Record<string, string | undefined> = {
${entries(headers, (json) => JSON.stringify(json))}
};

/** Cuerpo y equipamiento de cada ejercicio, para bajar todo a la vez. */
export const NEEDS: Record<string, string | undefined> = {
${entries(needs, (list) => `'${list.join(' ')}'`)}
};
`);
const total = [...wanted].reduce((sum, name) => sum + fs.statSync(path.join(out, name)).size, 0);
const ready = Object.values(needs).filter(([, ...equipment]) => equipment.every((name) => files[`equipment/${name}.bin`])).length;
console.log(`✓ ${ids.length} miniaturas, ${Object.keys(files).length} archivos 3D, ${(total / 1048576).toFixed(1)} MB. ${ready} ejercicios solo necesitan bajar su movimiento.`);
