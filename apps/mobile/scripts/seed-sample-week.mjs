#!/usr/bin/env node
/**
 * Semana de ejemplo: tres días de Full Body y tres sesiones de running por pasos.
 * Se crea como programa del entrenador; después se asigna al alumno desde el panel.
 *
 * Uso (desde apps/mobile):
 *   npm run seed:sample-week                                       → muestra la semana y verifica los ejercicios, no escribe nada
 *   npm run seed:sample-week -- --trainer coach@mail.com --apply   → la crea
 *   npm run seed:sample-week -- --trainer coach@mail.com --remove  → la borra (si no fue asignada ni usada)
 *
 * Requiere la migración 20261228100000_cardio_plan.sql.
 */
import { createClient } from '@supabase/supabase-js';
import { existsSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

export const PROGRAM = { program_key: 'semana-full-body-running', name: 'Full Body + Running · Semana 1', duration_weeks: 1 };

const NONE = { type: 'none' };
const OPEN = { type: 'open' };
const time = (seconds) => ({ type: 'time', seconds });
const meters = (m) => ({ type: 'distance', meters: m });
let n = 0;
const step = (kind, duration, note = null, target = NONE) => ({ type: 'step', id: `s${(n += 1)}`, kind, duration, target, note });
const repeat = (times, steps, skipLastRest = false) => ({ type: 'repeat', id: `r${(n += 1)}`, times, skipLastRest, steps });
const plan = (steps, goalMeters = null) => ({ version: 1, sport: 'run', goalMeters, steps });

/** [ejercicio, reps, superserie, descanso, nota] */
const FULL_BODY = [
  ['hevy-goblet-squat', '10', 'A', null],
  ['hevy-romanian-deadlift-dumbbell', '10', 'A', 90],
  ['hevy-bench-press-dumbbell', '10', 'B', null],
  ['hevy-dumbbell-row', '10', 'B', 90, '10 repeticiones por lado'],
  ['hevy-lat-pulldown-cable', '10', 'C', null],
  ['hevy-overhead-press-dumbbell', '10', 'C', 90],
  ['hevy-bicep-curl-dumbbell', '12', 'D', null],
  ['hevy-triceps-pushdown', '12', 'D', 60],
  ['hevy-plank', '40 s', null, null],
];
const FULL_BODY_NOTES =
  "RPE 7-8. Calentamiento 6': bici suave + movilidad. Los pares van encadenados: A1 directo a A2, recién ahí descansás. Dejá 2-3 reps en reserva, no busques el fallo.";

const gym = (day_of_week) => ({ day_of_week, title: 'Full Body', format: 'gym', duration_min: 50, notes: FULL_BODY_NOTES, exercises: FULL_BODY });
const run = (day_of_week, title, notes, duration_min, cardio_plan) => ({ day_of_week, title, format: 'cardio', notes, duration_min, cardio_plan });

/** day_of_week: 0 = lunes. `null` = sin día fijo. */
export const WEEK = [
  gym(0),
  run(1, 'Rodaje 12K con cuestas', 'Dentro de los 12 km tenés que lograr hacer 3 series de 8 cuestas.', 72, plan([
    step('warmup', OPEN, 'Rodaje suave'),
    repeat(3, [
      repeat(8, [step('work', OPEN, 'Cuesta'), step('recovery', OPEN, 'Bajada suave')]),
      step('recovery', OPEN, 'Rodaje suave'),
    ], true),
    step('cooldown', OPEN, 'Rodaje suave hasta completar los 12 km'),
  ], 12000)),
  gym(2),
  run(3, 'Sprints y 100 m en Z5', null, 68, plan([
    step('warmup', time(600), 'Suave'),
    repeat(4, [step('work', meters(80), 'Sprint'), step('rest', time(40))]),
    repeat(4, [
      repeat(6, [step('work', meters(100), null, { type: 'zone', zone: 5 }), step('rest', time(90))], true),
      step('rest', time(240), 'Pausa entre rondas'),
    ], true),
  ])),
  gym(5),
  run(null, "Rodaje suave 70'", null, 70, plan([step('work', time(4200), 'Rodaje suave')])),
];

/** Filas de `workout_exercises` para una rutina ya creada. */
export function exerciseRows(workoutId, exercises, newId = () => crypto.randomUUID()) {
  const groups = {};
  return exercises.map(([exercise_id, reps, group, rest_seconds, notes], sort_order) => ({
    workout_id: workoutId,
    exercise_id,
    sort_order,
    sets: 3,
    reps,
    rest_seconds,
    notes: notes ?? null,
    superset_group: group ? (groups[group] ??= newId()) : null,
    sets_detail: Array.from({ length: 3 }, () => ({ reps, kg: null })),
  }));
}

async function main() {
  const here = dirname(fileURLToPath(import.meta.url));
  for (const file of ['../.env', '../.env.local']) {
    const path = join(here, file);
    if (!existsSync(path)) continue;
    for (const line of readFileSync(path, 'utf8').split(/\r?\n/)) {
      const match = /^([A-Z0-9_]+)=(.*)$/.exec(line.trim());
      if (match && process.env[match[1]] === undefined) process.env[match[1]] = match[2].replace(/^["']|["']$/g, '');
    }
  }
  const url = process.env.EXPO_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) throw new Error('Faltan EXPO_PUBLIC_SUPABASE_URL / SUPABASE_SERVICE_ROLE_KEY en apps/mobile/.env');
  const db = createClient(url, key, { auth: { persistSession: false } });
  const must = ({ data, error }) => { if (error) throw new Error(error.message); return data; };

  const apply = process.argv.includes('--apply');
  const remove = process.argv.includes('--remove');
  const email = process.argv[process.argv.indexOf('--trainer') + 1];

  const ids = FULL_BODY.map(([id]) => id);
  const found = must(await db.from('exercises').select('id, name').in('id', ids));
  const names = new Map(found.map((e) => [e.id, e.name]));
  const missing = ids.filter((id) => !names.has(id));
  if (missing.length > 0) throw new Error(`Faltan ejercicios en la librería: ${missing.join(', ')}`);
  const DAYS = ['Lunes', 'Martes', 'Miércoles', 'Jueves', 'Viernes', 'Sábado', 'Domingo'];
  for (const d of WEEK) {
    console.log(`${(DAYS[d.day_of_week] ?? 'Sin día').padEnd(10)} ${d.title}`);
    for (const [id, reps, group, rest] of d.exercises ?? []) console.log(`           ${group ?? ' '} 3 × ${reps}  ${names.get(id)}${rest ? `  → ${rest}"` : ''}`);
  }
  if (!apply && !remove) { console.log('\nPrueba: no se escribió nada.'); return; }
  if (!process.argv.includes('--trainer') || !email?.includes('@')) throw new Error('Indicá el entrenador: --trainer mail@ejemplo.com');

  const { users } = must(await db.auth.admin.listUsers({ perPage: 1000 }));
  const user = users.find((u) => u.email?.toLowerCase() === email.toLowerCase());
  const trainer = user && must(await db.from('profiles').select('id, role').eq('id', user.id).maybeSingle());
  if (!trainer || !['trainer', 'admin'].includes(trainer.role)) throw new Error(`No hay un entrenador con el mail ${email}`);
  const program_key = `${PROGRAM.program_key}-${trainer.id.slice(0, 8)}`;
  const existing = must(await db.from('programs').select('id').eq('program_key', program_key).maybeSingle());

  if (remove) {
    if (!existing) { console.log('No existe: nada para borrar.'); return; }
    await removeProgram(db, must, existing.id, program_key);
    console.log('Semana borrada.');
    return;
  }
  if (existing) throw new Error('Esa semana ya está cargada para este entrenador.');

  const program = must(await db.from('programs').insert({ ...PROGRAM, program_key, trainer_id: trainer.id }).select('id').single());
  try {
    const phase = must(await db.from('training_phases')
      .insert({ program_key, trainer_id: trainer.id, phase_number: 1, name: PROGRAM.name, sort_order: 0, is_active: true }).select('id').single());
    for (const [i, d] of WEEK.entries()) {
      const type = d.format === 'cardio' ? 'cardio' : 'fuerza';
      const workout = must(await db.from('workouts').insert({
        trainer_id: trainer.id, title: d.title, workout_type: type, blocks: 1, format: d.format,
        duration_min: d.duration_min, notes: d.notes, cardio_plan: d.cardio_plan ?? null,
      }).select('id').single());
      must(await db.from('training_days').insert({
        phase_id: phase.id, day_number: i + 1, title: d.title, day_type: type, workout_id: workout.id, sort_order: i, day_of_week: d.day_of_week,
      }));
      if (d.exercises) must(await db.from('workout_exercises').insert(exerciseRows(workout.id, d.exercises)));
    }
  } catch (err) {
    await removeProgram(db, must, program.id, program_key).catch(() => undefined);
    throw err;
  }
  console.log(`\nListo: "${PROGRAM.name}" quedó en Programas de ${email}.`);
}

async function removeProgram(db, must, programId, program_key) {
  const phases = must(await db.from('training_phases').select('id').eq('program_key', program_key)).map((p) => p.id);
  const days = must(await db.from('training_days').select('id, workout_id').in('phase_id', phases));
  const workouts = days.map((d) => d.workout_id).filter(Boolean);
  const logs = must(await db.from('workout_logs').select('id').in('workout_id', workouts).limit(1));
  if (logs.length > 0) throw new Error('Ya hay entrenamientos registrados con esta semana: no se borra.');
  must(await db.from('training_days').delete().in('phase_id', phases));
  must(await db.from('workout_exercises').delete().in('workout_id', workouts));
  must(await db.from('workouts').delete().in('id', workouts));
  must(await db.from('training_phases').delete().in('id', phases));
  must(await db.from('programs').delete().eq('id', programId));
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
  main().catch((err) => { console.error(err.message); process.exit(1); });
}
