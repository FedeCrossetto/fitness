#!/usr/bin/env node
/**
 * TalktoFit 3D Exercises (MIT) como librería principal de ejercicios.
 *
 *   - Ejercicio nuestro que es el MISMO que uno de TalktoFit (data/talktofit-map.json,
 *     revisado a mano): conserva id, nombre, instrucciones e historial, y suma el
 *     modelo 3D (metadata.model3d) + miniatura. La imagen vieja queda en
 *     metadata.legacyImageUrl.
 *   - Ejercicio de la lista de Hevy que no teníamos (data/hevy-additions.json): fila nueva
 *     `hevy-<slug>` con el nombre exacto de Hevy, enlazada a su modelo 3D.
 *   - Ejercicio de TalktoFit que no teníamos: fila nueva `ttf-<id>`.
 *   - Ejercicio nuestro que TalktoFit no trae: se enlaza a uno hecho por nosotros con el
 *     mismo motor (ids `rf-…`, ver import-own-exercise-3d.mjs). Así no queda ninguno con foto.
 *
 * Uso (desde apps/mobile):
 *   npm run seed:talktofit                                   → dry run, no escribe nada
 *   TALKTOFIT_DIR=<clon> npm run seed:talktofit -- --apply   → sube media y escribe
 *   npm run seed:talktofit -- --rollback                     → deshace los cambios en la base
 *
 * Antes: import-own-exercise-3d.mjs (ejercicios propios) y render-exercise-3d-thumbs.mjs (miniaturas).
 * Requiere EXPO_PUBLIC_SUPABASE_URL y SUPABASE_SERVICE_ROLE_KEY en .env.
 */
import { createClient } from '@supabase/supabase-js';
import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs';
import { dirname, extname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const SOURCE = 'talktofit';
/** Tiene que coincidir con EXERCISE_3D_VERSION en packages/shared/src/training/exercise3d.ts */
const VERSION = 'v2.2.4';
const BUCKET = 'exercise-media';
const PREFIX = `${SOURCE}/${VERSION}`;
const CONCURRENCY = 8;

const apply = process.argv.includes('--apply');
const rollback = process.argv.includes('--rollback');

function loadEnvFile(path) {
  if (!existsSync(path)) return;
  for (const line of readFileSync(path, 'utf8').split(/\r?\n/)) {
    const match = /^([A-Z0-9_]+)=(.*)$/.exec(line.trim());
    if (match && process.env[match[1]] === undefined) process.env[match[1]] = match[2].replace(/^["']|["']$/g, '');
  }
}
loadEnvFile(join(here, '../.env'));
loadEnvFile(join(here, '../.env.local'));

const url = process.env.EXPO_PUBLIC_SUPABASE_URL;
const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
if (!url || !key) { console.error('Faltan EXPO_PUBLIC_SUPABASE_URL / SUPABASE_SERVICE_ROLE_KEY en apps/mobile/.env'); process.exit(1); }
const supabase = createClient(url, key, { auth: { persistSession: false } });

const readJson = (name) => JSON.parse(readFileSync(join(here, 'data', name), 'utf8'));
const own = readJson('exercise-3d-own-catalog.json');
const map = readJson('talktofit-map.json');
const es = readJson('talktofit-i18n-es.json');
/** Movimientos de TalktoFit que giraban hacia el lado equivocado: usamos nuestra versión corregida. */
const REPLACED = new Set(['bicycle-crunches', 'walking-lunge-with-twist']);
const catalog = [...readJson('talktofit-catalog.json').filter((item) => !REPLACED.has(item.id)), ...own];
/** `add`: ejercicios de Hevy que faltaban. `rename`: los que estaban con el nombre apenas distinto. */
const hevy = readJson('hevy-additions.json');
const addedIds = new Set(hevy.add.map((item) => item.id));
const byId = new Map(catalog.map((item) => [item.id, item]));
/** Textos que no describían bien el movimiento: se corrigen junto con el 3D (el rollback no los revierte). */
const FIXED_TEXTS = ['hevy-bicycle-crunch-raised-legs'];
const textsEs = readJson('authored-instructions.json');
const textsEn = readJson('i18n-en.json');

const MUSCLES_ES = {
  Quads: 'Cuadriceps', Glutes: 'Gluteos', Adductors: 'Aductores', Hamstrings: 'Isquiotibiales', 'Lower Back': 'Lumbares',
  Core: 'Abdominales', 'Upper Back': 'Espalda alta', Forearms: 'Antebrazos', Traps: 'Trapecios', 'Front Delts': 'Hombros',
  'Side Delts': 'Hombros', 'Rear Delts': 'Hombros', Triceps: 'Triceps', 'Hip Flexors': 'Flexores de cadera', Biceps: 'Biceps',
  Calves: 'Gemelos', Abductors: 'Abductores', Obliques: 'Oblicuos', Tibialis: 'Tibiales', Chest: 'Pecho', Lats: 'Dorsales', Neck: 'Cuello',
};
/** El catálogo no trae equipo: lo leemos del nombre, con los valores que ya usa la base. */
const EQUIPMENT = [
  [/ez-bar/, 'e-z curl bar'], [/dumbbell/, 'dumbbell'], [/kettlebell/, 'kettlebells'], [/suspension/, 'suspension'],
  [/cable|pallof/, 'cable'], [/smith|machine|lever|hammer-strength|pulldown|plate-loaded|elliptical|trainer|climber/, 'machine'],
  [/band/, 'bands'], [/barbell|landmine|trap-bar|yates|bradford|snatch|clean|jerk|deadlift|z-press|behind-the-neck|cuban|seal-row/, 'barbell'],
];
const equipmentFor = (id) => (/^bodyweight|single-legged/.test(id) ? 'body only' : EQUIPMENT.find(([test]) => test.test(id))?.[1] ?? 'body only');
const CARDIO_SETS = new Set(['r_cardio']);

const publicUrl = (path) => `${url}/storage/v1/object/public/${BUCKET}/${PREFIX}/${path}`;

function model3d(item) {
  return {
    source: SOURCE,
    version: VERSION,
    id: item.id,
    shares: item.muscles.map((muscle) => muscle.share),
    mistakes: item.mistakes.map(({ id, region, label }) => ({ id, region, en: label, es: es.mistakes[label] ?? label })),
  };
}

function newRow(item) {
  const cardio = CARDIO_SETS.has(item.set);
  const muscles = [...new Set(item.muscles.map((muscle) => MUSCLES_ES[muscle.name] ?? muscle.name))];
  const id = item.id.replace(/^rf-/, ''); // una versión corregida conserva el id del original
  const nameEs = es.names[id];
  if (!nameEs) throw new Error(`Sin nombre en español: ${id}`);
  return {
    id: `ttf-${id}`,
    external_source: SOURCE,
    external_id: id,
    slug: `ttf-${id}`,
    name: item.name,
    body_part: null,
    body_parts: [],
    target_muscles: muscles.slice(0, 1),
    secondary_muscles: muscles.slice(1),
    equipment: [equipmentFor(id)],
    exercise_type: cardio ? 'cardio' : 'fuerza',
    image_url: publicUrl(`thumbs/${item.id}.webp`),
    instructions: [],
    metadata: {
      model3d: model3d(item),
      i18n: {
        es: { name: nameEs, muscle: cardio ? 'Cardio' : muscles[0] },
        en: { name: item.name, muscle: cardio ? 'Cardio' : item.muscles[0].name },
      },
    },
  };
}

function hevyRow({ id, name, nameEs, model, equipment, exercise_type, instructionsEs, instructionsEn }) {
  const item = byId.get(model);
  if (!item) throw new Error(`${id} apunta a un modelo que no existe: ${model}`);
  const cardio = exercise_type === 'cardio';
  const muscles = [...new Set(item.muscles.map((muscle) => MUSCLES_ES[muscle.name] ?? muscle.name))];
  return {
    id,
    external_source: 'hevy',
    external_id: id.replace(/^hevy-/, ''),
    slug: id,
    name,
    body_part: null,
    body_parts: [],
    target_muscles: cardio ? ['Cardio'] : muscles.slice(0, 1),
    secondary_muscles: cardio ? muscles : muscles.slice(1),
    equipment,
    exercise_type,
    image_url: publicUrl(`thumbs/${item.id}.webp`),
    instructions: instructionsEs,
    metadata: {
      model3d: model3d(item),
      i18n: {
        es: { name: nameEs, muscle: cardio ? 'Cardio' : muscles[0], instructions: instructionsEs },
        en: { name, muscle: cardio ? 'Cardio' : item.muscles[0].name, instructions: instructionsEn },
      },
    },
  };
}

async function pool(items, work) {
  let next = 0;
  await Promise.all(Array.from({ length: CONCURRENCY }, async () => {
    while (next < items.length) await work(items[next++]);
  }));
}

async function retry(label, work) {
  for (let attempt = 1; ; attempt += 1) {
    const { data, error } = await work();
    if (!error) return data;
    if (attempt === 4) throw new Error(`${label}: ${error.message}`);
    await new Promise((resolve) => setTimeout(resolve, 500 * 2 ** attempt));
  }
}

async function fetchExercises() {
  const rows = [];
  for (let from = 0; ; from += 1000) {
    const page = await retry('leer exercises', () => supabase.from('exercises').select('id, name, image_url, metadata').order('id').range(from, from + 999));
    rows.push(...page);
    if (page.length < 1000) return rows;
  }
}

const TYPES = { '.json': 'application/json', '.jpg': 'image/jpeg', '.webp': 'image/webp', '.txt': 'text/plain' };

function mediaFiles() {
  const root = process.env.TALKTOFIT_DIR;
  const thumbs = join(here, 'data/media-cache/talktofit-thumbs');
  if (!root || !existsSync(join(root, 'data/clips'))) return null;
  const ownRoot = join(here, 'data/media-cache/exercise-3d-own');
  if (!existsSync(join(ownRoot, 'clips'))) throw new Error('Faltan los ejercicios propios — ¿corriste import-own-exercise-3d.mjs?');
  const list = (base, dirs) => dirs.flatMap((dir) => readdirSync(join(base, dir)).map((name) => ({ path: join(base, dir, name), to: `${dir}/${name}` })));
  const files = [...list(join(root, 'data'), ['clips', 'rigs', 'skins', 'equipment']), ...list(ownRoot, ['clips', 'equipment'])];
  const clips = new Set(files.map((file) => file.to));
  const noClip = catalog.filter(({ id }) => !clips.has(`clips/${id}-male.bin`) || !clips.has(`clips/${id}-female.bin`));
  if (noClip.length > 0) throw new Error(`Sin clip: ${noClip.map((item) => item.id).join(', ')}`);
  files.push({ path: join(root, 'LICENSE'), to: 'LICENSE.txt' });
  for (const item of catalog) files.push({ path: join(thumbs, `${item.id}.webp`), to: `thumbs/${item.id}.webp` });
  const missing = files.filter((file) => !existsSync(file.path));
  if (missing.length > 0) throw new Error(`Faltan ${missing.length} archivos (ej. ${missing[0].path}) — ¿corriste render-exercise-3d-thumbs.mjs?`);
  return files.map((file) => ({ ...file, size: statSync(file.path).size }));
}

/** Ya subidos con el mismo tamaño: así una corrida cortada se retoma. */
async function uploadedSizes() {
  const sizes = new Map();
  for (const dir of ['clips', 'rigs', 'skins', 'equipment', 'thumbs']) {
    for (let offset = 0; ; offset += 1000) {
      const page = await retry(`listar ${dir}`, () => supabase.storage.from(BUCKET).list(`${PREFIX}/${dir}`, { limit: 1000, offset }));
      for (const file of page) sizes.set(`${dir}/${file.name}`, file.metadata?.size);
      if (page.length < 1000) break;
    }
  }
  return sizes;
}

/** Filas que agrega este script (las demás ya estaban y solo se enlazan). */
const isOurs = (id) => id.startsWith('ttf-') || addedIds.has(id);

async function undo(rows) {
  const linked = rows.filter((row) => map[row.id] && row.metadata?.model3d?.source === SOURCE);
  await pool(linked, (row) => {
    const { model3d: _model, legacyImageUrl = null, legacyName, ...metadata } = row.metadata;
    const patch = { image_url: legacyImageUrl, metadata };
    if (legacyName) {
      patch.name = legacyName;
      metadata.i18n = { ...metadata.i18n, en: { ...metadata.i18n?.en, name: legacyName } };
    }
    return retry(row.id, () => supabase.from('exercises').update(patch).eq('id', row.id));
  });
  const ours = rows.filter((row) => isOurs(row.id)).map((row) => row.id);
  let removed = 0;
  for (let i = 0; i < ours.length; i += 100) {
    const ids = ours.slice(i, i + 100);
    const inUse = await retry('uso', () => supabase.from('workout_exercises').select('exercise_id').in('exercise_id', ids));
    const inRecords = await retry('récords', () => supabase.from('personal_records').select('exercise_id').in('exercise_id', ids));
    const used = new Set([...inUse, ...inRecords].map((row) => row.exercise_id));
    const free = ids.filter((id) => !used.has(id));
    if (free.length > 0) await retry('borrar', () => supabase.from('exercises').delete().in('id', free));
    removed += free.length;
  }
  console.log(`✓ Rollback: ${linked.length} ejercicios restaurados, ${removed} agregados quitados, ${ours.length - removed} conservados por estar en rutinas o récords.`);
}

async function main() {
  const rows = await fetchExercises();
  if (rollback) return undo(rows);

  const links = rows.filter((row) => map[row.id]).map((row) => {
    const item = byId.get(map[row.id]);
    if (!item) throw new Error(`${row.id} apunta a un modelo que no existe: ${map[row.id]}`);
    const metadata = { ...row.metadata, model3d: model3d(item) };
    // Solo la primera vez: en una segunda corrida image_url ya es la miniatura.
    if (!row.metadata?.model3d) metadata.legacyImageUrl = row.image_url;
    const patch = { id: row.id, image_url: publicUrl(`thumbs/${item.id}.webp`), metadata };
    if (FIXED_TEXTS.includes(row.id)) {
      patch.instructions = textsEs[row.id];
      metadata.i18n = {
        ...metadata.i18n,
        es: { ...metadata.i18n?.es, instructions: textsEs[row.id] },
        en: { ...metadata.i18n?.en, instructions: textsEn[row.id] },
      };
    }
    const renamed = hevy.rename[row.id];
    if (renamed) {
      if (row.name !== renamed) metadata.legacyName = row.name;
      patch.name = renamed;
      metadata.i18n = { ...metadata.i18n, en: { ...metadata.i18n?.en, name: renamed } };
    }
    return patch;
  });
  const linkedIds = new Set([...Object.values(map), ...hevy.add.map((item) => item.model)]);
  const added = hevy.add.map(hevyRow);
  const fresh = [...added, ...catalog.filter((item) => !linkedIds.has(item.id)).map(newRow)];
  const kept = rows.filter((row) => !map[row.id] && !isOurs(row.id));
  const files = mediaFiles();
  const done = await uploadedSizes();
  const pending = files?.filter((file) => done.get(file.to) !== file.size) ?? [];
  const mb = (list) => `${Math.round(list.reduce((sum, file) => sum + file.size, 0) / 1e6)} MB`;

  console.log(`TalktoFit ${VERSION} → Supabase (${apply ? 'APPLY' : 'dry run'})`);
  console.log(`  Enlazados a 3D:            ${links.length}`);
  console.log(`  Nuevos:                    ${fresh.length}`);
  console.log(`    de esos, de Hevy:        ${added.length}`);
  console.log(`  Con 3D hecho por nosotros: ${[...links, ...fresh].filter((row) => row.metadata.model3d.id.startsWith('rf-')).length}`);
  console.log(`  Quedan sin 3D:             ${kept.length} (con foto: ${kept.filter((row) => row.image_url).length})`);
  console.log(`  Total en la librería:      ${rows.filter((row) => !isOurs(row.id)).length + fresh.length}`);
  console.log(files ? `  Archivos por subir:        ${pending.length} de ${files.length} (${mb(pending)} de ${mb(files)})` : '  Archivos: sin TALKTOFIT_DIR, no se revisan');
  if (!apply) { console.log('\nNo se escribió nada. Para aplicar: --apply'); return; }
  if (!files) throw new Error('--apply necesita TALKTOFIT_DIR (clon de talktofit-3d-exercises)');

  // Primero los archivos: la base nunca apunta a algo que todavía no está.
  let count = 0;
  await pool(pending, async (file) => {
    await retry(file.to, () => supabase.storage.from(BUCKET).upload(`${PREFIX}/${file.to}`, readFileSync(file.path), {
      contentType: TYPES[extname(file.path)] ?? 'application/octet-stream', cacheControl: '31536000', upsert: true,
    }));
    count += 1;
    if (count % 100 === 0) console.log(`  … ${count}/${pending.length}`);
  });
  for (let i = 0; i < fresh.length; i += 50) {
    await retry('nuevos', () => supabase.from('exercises').upsert(fresh.slice(i, i + 50), { onConflict: 'id' }));
  }
  await pool(links, ({ id, ...patch }) => retry(id, () => supabase.from('exercises').update(patch).eq('id', id)));
  console.log(`✓ ${pending.length} archivos, ${fresh.length} ejercicios nuevos, ${links.length} enlazados.`);
}

main().catch((err) => { console.error('\nError:', err.message ?? err); process.exit(1); });
