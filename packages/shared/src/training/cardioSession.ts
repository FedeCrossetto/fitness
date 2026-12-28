import {
  type CardioDuration,
  type CardioSegment,
  type CardioSport,
  type CardioStepKind,
  type CardioTarget,
} from './cardioPlan';

/**
 * Motor del player de cardio. Todo sale de timestamps reales, así el reloj no
 * se atrasa si el teléfono suspende la app: los pasos por tiempo avanzan
 * solos y los de distancia o libres esperan a que el alumno toque "Listo".
 */
export interface CardioSessionState {
  workoutId: string;
  workoutTitle: string;
  startedAt: number;
  /** Paso actual; igual a la cantidad de pasos cuando terminó. */
  index: number;
  stepStartedAt: number;
  /** Momento en que se pausó, o `null` si está corriendo. */
  pausedAt: number | null;
  /** Segundos reales de cada paso terminado, por posición. `null` = salteado. */
  actual: (number | null)[];
  finishedAt: number | null;
}

export interface CardioStepResult {
  kind: CardioStepKind;
  note: string | null;
  duration: CardioDuration;
  target: CardioTarget;
  reps: CardioSegment['reps'];
  /** Segundos reales; `null` si se salteó o no se llegó a hacer. */
  seconds: number | null;
}

export interface CardioSessionResult {
  sport: CardioSport;
  completedSteps: number;
  totalSteps: number;
  steps: CardioStepResult[];
}

export function createCardioSession(workoutId: string, workoutTitle: string, now: number): CardioSessionState {
  return { workoutId, workoutTitle, startedAt: now, index: 0, stepStartedAt: now, pausedAt: null, actual: [], finishedAt: null };
}

function clockNow(s: CardioSessionState, now: number): number {
  return s.finishedAt ?? s.pausedAt ?? now;
}

export function cardioStepElapsedMs(s: CardioSessionState, now: number): number {
  return Math.max(0, clockNow(s, now) - s.stepStartedAt);
}

export function cardioSessionElapsedMs(s: CardioSessionState, now: number): number {
  return Math.max(0, clockNow(s, now) - s.startedAt);
}

function closeStep(s: CardioSessionState, segments: CardioSegment[], at: number, seconds: number | null): CardioSessionState {
  const actual = [...s.actual];
  while (actual.length < s.index) actual.push(null);
  actual[s.index] = seconds;
  const index = s.index + 1;
  return { ...s, actual, index, stepStartedAt: at, finishedAt: index >= segments.length ? at : null };
}

/** Avanza todos los pasos por tiempo que ya vencieron. */
export function tickCardioSession(s: CardioSessionState, segments: CardioSegment[], now: number): CardioSessionState {
  if (s.pausedAt != null || s.finishedAt != null) return s;
  let state = s;
  while (state.finishedAt == null) {
    const seg = segments[state.index];
    if (!seg || seg.duration.type !== 'time') break;
    const end = state.stepStartedAt + seg.duration.seconds * 1000;
    if (now < end) break;
    state = closeStep(state, segments, end, seg.duration.seconds);
  }
  return state;
}

/** "Listo": termina el paso actual con el tiempo que llevó. */
export function lapCardioSession(s: CardioSessionState, segments: CardioSegment[], now: number): CardioSessionState {
  if (s.finishedAt != null || s.index >= segments.length) return s;
  const at = clockNow(s, now);
  return closeStep(s, segments, at, Math.round(cardioStepElapsedMs(s, now) / 1000));
}

/** Saltea el paso actual: queda registrado como no hecho. */
export function skipCardioStep(s: CardioSessionState, segments: CardioSegment[], now: number): CardioSessionState {
  if (s.finishedAt != null || s.index >= segments.length) return s;
  return closeStep(s, segments, clockNow(s, now), null);
}

/** Vuelve al paso anterior (o reinicia el primero). */
export function previousCardioStep(s: CardioSessionState, now: number): CardioSessionState {
  const at = s.pausedAt ?? now;
  const index = Math.max(0, s.index - 1);
  return { ...s, index, actual: s.actual.slice(0, index), stepStartedAt: at, finishedAt: null };
}

export function pauseCardioSession(s: CardioSessionState, now: number): CardioSessionState {
  return s.pausedAt != null || s.finishedAt != null ? s : { ...s, pausedAt: now };
}

export function resumeCardioSession(s: CardioSessionState, now: number): CardioSessionState {
  if (s.pausedAt == null) return s;
  const gap = now - s.pausedAt;
  return { ...s, pausedAt: null, startedAt: s.startedAt + gap, stepStartedAt: s.stepStartedAt + gap };
}

/** Próximos cambios automáticos de paso, para avisar con la pantalla apagada. */
export function upcomingCardioTransitions(s: CardioSessionState, segments: CardioSegment[], limit = 20): { at: number; nextIndex: number }[] {
  if (s.pausedAt != null || s.finishedAt != null) return [];
  const out: { at: number; nextIndex: number }[] = [];
  let at = s.stepStartedAt;
  for (let i = s.index; i < segments.length && out.length < limit; i += 1) {
    const d = segments[i]!.duration;
    if (d.type !== 'time') break;
    at += d.seconds * 1000;
    out.push({ at, nextIndex: i + 1 });
  }
  return out;
}

export function buildCardioResult(s: CardioSessionState, segments: CardioSegment[], sport: CardioSport, now: number): CardioSessionResult {
  const steps = segments.map((seg, i): CardioStepResult => {
    // El paso que se estaba haciendo al frenar cuenta con lo que llevaba.
    const current = i === s.index && s.finishedAt == null ? Math.round(cardioStepElapsedMs(s, now) / 1000) : null;
    return {
      kind: seg.kind,
      note: seg.note,
      duration: seg.duration,
      target: seg.target,
      reps: seg.reps,
      seconds: i < s.index ? (s.actual[i] ?? null) : current || null,
    };
  });
  const completedSteps = steps.filter((st, i) => i < s.index && st.seconds != null).length;
  return { sport, completedSteps, totalSteps: segments.length, steps };
}

/** Metros prescriptos de los pasos por distancia que se completaron. */
export function completedCardioMeters(result: CardioSessionResult): number {
  // El último paso con tiempo puede estar a medias: solo cuentan los terminados.
  let left = result.completedSteps;
  let meters = 0;
  for (const st of result.steps) {
    if (left <= 0) break;
    if (st.seconds == null) continue;
    left -= 1;
    if (st.duration.type === 'distance') meters += st.duration.meters;
  }
  return meters;
}

/**
 * Distancia para precargar en el resumen. Solo si surge del plan: el total
 * pedido cuando se hizo todo, o la suma si todo el trabajo iba por distancia.
 * Con pasos por tiempo o libres no se puede saber y la carga el alumno.
 */
export function suggestedCardioMeters(result: CardioSessionResult, goalMeters: number | null): number | null {
  if (result.completedSteps === 0) return null;
  if (goalMeters && result.completedSteps === result.totalSteps) return goalMeters;
  const done = result.steps.filter((s) => s.seconds != null && s.kind !== 'rest');
  if (done.some((s) => s.duration.type !== 'distance')) return null;
  return completedCardioMeters(result) || null;
}
