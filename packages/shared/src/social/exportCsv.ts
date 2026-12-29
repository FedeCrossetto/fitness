import type { WorkoutSessionDetail } from '../training/workoutSession';
import { setBadges, workoutSeconds } from '../training/workoutSession';

type Cell = string | number | null | undefined;

/** Punto y coma con coma decimal: así lo abre Excel en español y lo detecta Google Sheets. */
export function toCsv(rows: Cell[][]): string {
  const cell = (value: Cell): string => {
    if (value == null) return '';
    if (typeof value === 'number') return String(value).replace('.', ',');
    // Un texto que empieza así se ejecutaría como fórmula al abrir el archivo.
    const safe = /^[=+\-@\t\r]/.test(value) ? `'${value}` : value;
    return /[";\n\r]/.test(safe) ? `"${safe.replace(/"/g, '""')}"` : safe;
  };
  return `\uFEFF${rows.map((row) => row.map(cell).join(';')).join('\r\n')}\r\n`;
}

export interface ExportLog {
  date: string;
  workout_name: string;
  workout_type: string | null;
  elapsed_seconds: number | null;
  duration_seconds: number | null;
  duration_min: number | null;
  distance: number | null;
  distance_unit: string | null;
  rpe: number | null;
  comments: string | null;
  session_detail: WorkoutSessionDetail | null;
}

/** Una fila por serie hecha; los entrenamientos sin series (cardio) van en una sola fila. */
export function workoutsCsv(logs: ExportLog[]): string {
  const rows: Cell[][] = [['Fecha', 'Entrenamiento', 'Tipo', 'Minutos', 'Distancia', 'Unidad', 'Esfuerzo', 'Comentarios', 'Ejercicio', 'Serie', 'Kilos', 'Repeticiones']];
  for (const log of logs) {
    const seconds = workoutSeconds(log);
    const base: Cell[] = [log.date, log.workout_name, log.workout_type, Math.round(seconds / 60), log.distance || null, log.distance ? log.distance_unit : null, log.rpe, log.comments];
    const sets = (log.session_detail?.exercises ?? []).flatMap((exercise) => {
      const badges = setBadges(exercise.sets);
      return exercise.sets.flatMap((set, i) => (set.completed ? [[exercise.exerciseName, badges[i], set.weightKg, set.reps] as Cell[]] : []));
    });
    if (sets.length === 0) rows.push(base);
    else for (const set of sets) rows.push([...base, ...set]);
  }
  return toCsv(rows);
}
