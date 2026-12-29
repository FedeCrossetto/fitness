/**
 * Sesión de cardio estructurada (estilo Garmin): una lista de pasos y ciclos
 * de repetición, que pueden anidarse. La arma el coach en el panel web, se
 * guarda en `workouts.cardio_plan` y la reproduce el player del mobile.
 */

export type CardioSport = 'run' | 'bike' | 'swim' | 'row' | 'walk' | 'other';
export type CardioStepKind = 'warmup' | 'work' | 'recovery' | 'rest' | 'cooldown';

export type CardioDuration =
  | { type: 'time'; seconds: number }
  | { type: 'distance'; meters: number }
  /** Sin medida fija: termina cuando el alumno toca "Listo" (botón Lap). */
  | { type: 'open' };

export type CardioTarget =
  | { type: 'none' }
  /** Zona de intensidad 1–5. */
  | { type: 'zone'; zone: number }
  /** Ritmo en segundos por km. `from` es el más rápido. */
  | { type: 'pace'; from: number; to: number }
  /** Frecuencia cardíaca en ppm. */
  | { type: 'hr'; from: number; to: number }
  /** Esfuerzo percibido 1–10. */
  | { type: 'rpe'; from: number; to: number };

export interface CardioStep {
  type: 'step';
  id: string;
  kind: CardioStepKind;
  duration: CardioDuration;
  target: CardioTarget;
  /** Nombre o indicación corta del coach, ej. "Cuesta". */
  note: string | null;
}

export interface CardioRepeat {
  type: 'repeat';
  id: string;
  times: number;
  /** Saltea la pausa final de la última vuelta (como en Garmin). */
  skipLastRest: boolean;
  steps: CardioNode[];
}

export type CardioNode = CardioStep | CardioRepeat;

export interface CardioPlan {
  version: 1;
  sport: CardioSport;
  /** Objetivo total de la sesión, ej. "12 km" aunque haya pasos libres. */
  goalMeters: number | null;
  steps: CardioNode[];
}

export const CARDIO_SPORTS: CardioSport[] = ['run', 'bike', 'swim', 'row', 'walk', 'other'];
export const CARDIO_STEP_KINDS: CardioStepKind[] = ['warmup', 'work', 'recovery', 'rest', 'cooldown'];
export const CARDIO_MAX_DEPTH = 3;
export const CARDIO_MAX_TIMES = 99;
/** Tope de pasos ya desplegados: evita que un plan absurdo cuelgue la app. */
export const CARDIO_MAX_SEGMENTS = 1000;

const SPORT_LABEL: Record<CardioSport, { es: string; en: string }> = {
  run: { es: 'Correr', en: 'Run' },
  bike: { es: 'Bici', en: 'Bike' },
  swim: { es: 'Natación', en: 'Swim' },
  row: { es: 'Remo', en: 'Row' },
  walk: { es: 'Caminar', en: 'Walk' },
  other: { es: 'Otro', en: 'Other' },
};

const KIND_LABEL: Record<CardioStepKind, { es: string; en: string }> = {
  warmup: { es: 'Calentamiento', en: 'Warm-up' },
  work: { es: 'Trabajo', en: 'Work' },
  recovery: { es: 'Recuperación', en: 'Recovery' },
  rest: { es: 'Descanso', en: 'Rest' },
  cooldown: { es: 'Enfriamiento', en: 'Cool-down' },
};

/** Colores por tipo de paso, compartidos por web y mobile. */
export const CARDIO_KIND_COLOR: Record<CardioStepKind, string> = {
  warmup: '#F59E0B',
  work: '#3B82F6',
  recovery: '#14B8A6',
  rest: '#94A3B8',
  cooldown: '#8B5CF6',
};

type Lang = 'es' | 'en';

export function cardioSportLabel(sport: CardioSport, lang: Lang = 'es'): string {
  return SPORT_LABEL[sport][lang];
}

/** El paso de trabajo toma el nombre del deporte: "Correr", "Bici"… */
export function cardioKindLabel(kind: CardioStepKind, sport: CardioSport, lang: Lang = 'es'): string {
  if (kind === 'work' && sport !== 'other') return SPORT_LABEL[sport][lang];
  return KIND_LABEL[kind][lang];
}

// ── Construcción ──────────────────────────────────────────────────────────

let idCounter = 0;
export function newCardioId(): string {
  idCounter += 1;
  return `s${Date.now().toString(36)}${idCounter.toString(36)}${Math.random().toString(36).slice(2, 6)}`;
}

export function createCardioStep(kind: CardioStepKind, patch: Partial<Omit<CardioStep, 'type' | 'id' | 'kind'>> = {}): CardioStep {
  const defaults: Record<CardioStepKind, CardioDuration> = {
    warmup: { type: 'time', seconds: 600 },
    work: { type: 'distance', meters: 1000 },
    recovery: { type: 'time', seconds: 120 },
    rest: { type: 'time', seconds: 60 },
    cooldown: { type: 'time', seconds: 600 },
  };
  return { type: 'step', id: newCardioId(), kind, duration: defaults[kind], target: { type: 'none' }, note: null, ...patch };
}

export function createCardioRepeat(times: number, steps: CardioNode[], skipLastRest = false): CardioRepeat {
  return { type: 'repeat', id: newCardioId(), times, skipLastRest, steps };
}

/** Plan inicial al crear una rutina de cardio: calentar, correr, enfriar. */
export function createDefaultCardioPlan(sport: CardioSport = 'run'): CardioPlan {
  return {
    version: 1,
    sport,
    goalMeters: null,
    steps: [
      createCardioStep('warmup'),
      createCardioStep('work', { duration: { type: 'distance', meters: 5000 } }),
      createCardioStep('cooldown'),
    ],
  };
}

// ── Lectura segura del JSON guardado ──────────────────────────────────────

function num(value: unknown, min: number, max: number): number | null {
  const n = typeof value === 'number' ? value : NaN;
  if (!Number.isFinite(n)) return null;
  return Math.min(max, Math.max(min, Math.round(n)));
}

function parseDuration(raw: unknown): CardioDuration {
  const d = (raw ?? {}) as Record<string, unknown>;
  if (d.type === 'time') {
    const seconds = num(d.seconds, 1, 86_400);
    if (seconds != null) return { type: 'time', seconds };
  }
  if (d.type === 'distance') {
    const meters = num(d.meters, 1, 1_000_000);
    if (meters != null) return { type: 'distance', meters };
  }
  return { type: 'open' };
}

function parseTarget(raw: unknown): CardioTarget {
  const t = (raw ?? {}) as Record<string, unknown>;
  if (t.type === 'zone') {
    const zone = num(t.zone, 1, 5);
    if (zone != null) return { type: 'zone', zone };
  }
  if (t.type === 'pace' || t.type === 'hr' || t.type === 'rpe') {
    const [min, max] = t.type === 'pace' ? [60, 3600] : t.type === 'hr' ? [40, 230] : [1, 10];
    const a = num(t.from, min, max);
    const b = num(t.to, min, max);
    if (a != null && b != null) return { type: t.type, from: Math.min(a, b), to: Math.max(a, b) };
  }
  return { type: 'none' };
}

function parseNodes(raw: unknown, depth: number): CardioNode[] {
  if (!Array.isArray(raw)) return [];
  const out: CardioNode[] = [];
  for (const item of raw) {
    if (!item || typeof item !== 'object') continue;
    const n = item as Record<string, unknown>;
    const id = typeof n.id === 'string' && n.id ? n.id : newCardioId();
    if (n.type === 'repeat') {
      if (depth >= CARDIO_MAX_DEPTH) continue;
      out.push({
        type: 'repeat',
        id,
        times: num(n.times, 1, CARDIO_MAX_TIMES) ?? 1,
        skipLastRest: n.skipLastRest === true,
        steps: parseNodes(n.steps, depth + 1),
      });
    } else if (n.type === 'step') {
      out.push({
        type: 'step',
        id,
        kind: CARDIO_STEP_KINDS.includes(n.kind as CardioStepKind) ? (n.kind as CardioStepKind) : 'work',
        duration: parseDuration(n.duration),
        target: parseTarget(n.target),
        note: typeof n.note === 'string' && n.note.trim() ? n.note.trim() : null,
      });
    }
  }
  return out;
}

/** Convierte lo guardado en la base a un plan válido; `null` si no hay plan. */
export function parseCardioPlan(raw: unknown): CardioPlan | null {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  const p = raw as Record<string, unknown>;
  if (!Array.isArray(p.steps)) return null;
  return {
    version: 1,
    sport: CARDIO_SPORTS.includes(p.sport as CardioSport) ? (p.sport as CardioSport) : 'run',
    goalMeters: num(p.goalMeters, 1, 1_000_000),
    steps: parseNodes(p.steps, 0),
  };
}

// ── Edición del árbol (inmutable) ─────────────────────────────────────────

export function mapCardioNodes(nodes: CardioNode[], id: string, fn: (node: CardioNode) => CardioNode[]): CardioNode[] {
  return nodes.flatMap((node) => {
    if (node.id === id) return fn(node);
    if (node.type === 'repeat') return [{ ...node, steps: mapCardioNodes(node.steps, id, fn) }];
    return [node];
  });
}

export function cloneCardioNode(node: CardioNode): CardioNode {
  return node.type === 'repeat'
    ? { ...node, id: newCardioId(), steps: node.steps.map(cloneCardioNode) }
    : { ...node, id: newCardioId() };
}

/** Mueve un nodo un lugar entre sus hermanos (dentro de su mismo ciclo). */
export function moveCardioNode(nodes: CardioNode[], id: string, delta: -1 | 1): CardioNode[] {
  const index = nodes.findIndex((n) => n.id === id);
  if (index >= 0) {
    const to = index + delta;
    if (to < 0 || to >= nodes.length) return nodes;
    const next = [...nodes];
    const [moved] = next.splice(index, 1);
    next.splice(to, 0, moved!);
    return next;
  }
  return nodes.map((n) => (n.type === 'repeat' ? { ...n, steps: moveCardioNode(n.steps, id, delta) } : n));
}

/** Mueve `id` para que quede antes o después de `targetId`, aunque esté en otro ciclo. */
export function relocateCardioNode(nodes: CardioNode[], id: string, targetId: string, place: 'before' | 'after' | 'inside'): CardioNode[] {
  if (id === targetId) return nodes;
  let moved: CardioNode | null = null;
  const without = mapCardioNodes(nodes, id, (n) => { moved = n; return []; });
  if (!moved) return nodes;
  const node: CardioNode = moved;
  let placed = false;
  const result = mapCardioNodes(without, targetId, (t) => {
    placed = true;
    if (place === 'inside' && t.type === 'repeat') return [{ ...t, steps: [...t.steps, node] }];
    return place === 'before' ? [node, t] : [t, node];
  });
  // Destino dentro del propio ciclo movido, o demasiado anidado: no se mueve.
  if (!placed || cardioDepth(result) > CARDIO_MAX_DEPTH) return nodes;
  return result;
}

export function cardioDepth(nodes: CardioNode[]): number {
  return nodes.reduce((max, n) => (n.type === 'repeat' ? Math.max(max, 1 + cardioDepth(n.steps)) : max), 0);
}

// ── Despliegue: del árbol a la lista que se ejecuta ───────────────────────

export interface CardioSegment {
  key: string;
  stepId: string;
  kind: CardioStepKind;
  duration: CardioDuration;
  target: CardioTarget;
  note: string | null;
  /** Vueltas en curso, de afuera hacia adentro. Vacío fuera de un ciclo. */
  reps: { current: number; total: number }[];
}

function isRestNode(node: CardioNode | undefined): boolean {
  return node?.type === 'step' && (node.kind === 'rest' || node.kind === 'recovery');
}

export function expandCardioPlan(plan: Pick<CardioPlan, 'steps'>): CardioSegment[] {
  const out: CardioSegment[] = [];
  const walk = (nodes: CardioNode[], reps: CardioSegment['reps'], prefix: string): void => {
    for (const node of nodes) {
      if (out.length >= CARDIO_MAX_SEGMENTS) return;
      if (node.type === 'step') {
        out.push({
          key: `${prefix}${node.id}`,
          stepId: node.id,
          kind: node.kind,
          duration: node.duration,
          target: node.target,
          note: node.note,
          reps,
        });
        continue;
      }
      for (let i = 1; i <= node.times; i += 1) {
        const dropLast = node.skipLastRest && i === node.times && node.steps.length > 1 && isRestNode(node.steps[node.steps.length - 1]);
        const steps = dropLast ? node.steps.slice(0, -1) : node.steps;
        walk(steps, [...reps, { current: i, total: node.times }], `${prefix}${node.id}.${i}/`);
      }
    }
  };
  walk(plan.steps, [], '');
  return out;
}

// ── Totales ───────────────────────────────────────────────────────────────

export interface CardioTotals {
  /** Suma de los pasos medidos por tiempo. */
  timedSeconds: number;
  /** Suma de los pasos medidos por distancia. */
  meters: number;
  /** Distancia de toda la sesión; `null` si una parte va por tiempo o libre. */
  totalMeters: number | null;
  /** Pasos sin medida fija. */
  openSteps: number;
  segments: number;
  /** Duración estimada; `null` si no alcanza la información para estimarla. */
  estimatedSeconds: number | null;
}

/** Ritmo de referencia (s/km) para estimar distancias sin ritmo objetivo. */
const DEFAULT_PACE: Record<CardioSport, number> = { run: 360, bike: 150, swim: 1500, row: 300, walk: 660, other: 360 };
const ZONE_FACTOR = [1.2, 1.1, 1, 0.9, 0.8];

function paceFor(target: CardioTarget, sport: CardioSport): number {
  if (target.type === 'pace') return (target.from + target.to) / 2;
  if (target.type === 'zone') return DEFAULT_PACE[sport] * ZONE_FACTOR[target.zone - 1]!;
  return DEFAULT_PACE[sport];
}

export function cardioTotals(plan: CardioPlan): CardioTotals {
  const segments = expandCardioPlan(plan);
  let timedSeconds = 0;
  let meters = 0;
  let openSteps = 0;
  let distanceSeconds = 0;
  let unmeasured = false;
  for (const s of segments) {
    if (s.duration.type !== 'distance' && s.kind !== 'rest') unmeasured = true;
    if (s.duration.type === 'time') timedSeconds += s.duration.seconds;
    else if (s.duration.type === 'distance') {
      meters += s.duration.meters;
      distanceSeconds += (s.duration.meters / 1000) * paceFor(s.target, plan.sport);
    } else openSteps += 1;
  }
  let estimatedSeconds: number | null = null;
  if (openSteps === 0 && segments.length > 0) estimatedSeconds = Math.round(timedSeconds + distanceSeconds);
  else if (plan.goalMeters) estimatedSeconds = Math.round((plan.goalMeters / 1000) * DEFAULT_PACE[plan.sport]);
  const totalMeters = plan.goalMeters ?? (unmeasured || meters === 0 ? null : meters);
  return { timedSeconds, meters, totalMeters, openSteps, segments: segments.length, estimatedSeconds };
}

/** Minutos para `workouts.duration_min`; `null` si no se puede estimar. */
export function cardioEstimatedMinutes(plan: CardioPlan): number | null {
  const { estimatedSeconds } = cardioTotals(plan);
  return estimatedSeconds ? Math.max(1, Math.round(estimatedSeconds / 60)) : null;
}

// ── Formato ───────────────────────────────────────────────────────────────

function decimal(n: number, lang: Lang): string {
  const s = String(Math.round(n * 100) / 100);
  return lang === 'es' ? s.replace('.', ',') : s;
}

/** Distancia de un registro, en la unidad en que se cargó: "12,04 km". */
export function formatLogDistance(distance: number, unit: string | null | undefined, lang: Lang = 'es'): string {
  return `${decimal(distance, lang)} ${unit ?? 'km'}`;
}

export function formatCardioDistance(meters: number, lang: Lang = 'es'): string {
  return meters < 1000 ? `${Math.round(meters)} m` : `${decimal(meters / 1000, lang)} km`;
}

/** 40" · 1'30" · 10' · 1 h 10' */
export function formatCardioTime(totalSeconds: number): string {
  const s = Math.max(0, Math.round(totalSeconds));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const sec = s % 60;
  if (h > 0) return m > 0 ? `${h} h ${m}'` : `${h} h`;
  if (m > 0) return sec > 0 ? `${m}'${String(sec).padStart(2, '0')}"` : `${m}'`;
  return `${sec}"`;
}

/** m:ss, para ritmos y relojes de menos de una hora. */
export function formatPace(secondsPerKm: number): string {
  const s = Math.max(0, Math.round(secondsPerKm));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}

/**
 * Ritmo medio de un cardio guardado, en la unidad de cada deporte: km/h en bici,
 * por 100 m en natación y por kilómetro (o milla) en el resto.
 * `activity` es el nombre que quedó en el registro.
 */
export function averagePace(seconds: number, distance: number | null, unit: string | null, activity: string | null, lang: Lang = 'es'): string | null {
  if (!distance || distance <= 0 || seconds <= 0) return null;
  const length = unit ?? 'km';
  if (activity === cardioSportLabel('bike')) return `${decimal(Math.round((distance / seconds) * 36000) / 10, lang)} ${length}/h`;
  if (activity === cardioSportLabel('swim') && length === 'km') return `${formatPace(seconds / distance / 10)} /100 m`;
  return `${formatPace(seconds / distance)} /${length}`;
}

export function parsePace(text: string): number | null {
  const m = /^\s*(\d{1,2}):([0-5]\d)\s*$/.exec(text);
  if (!m) return null;
  const s = Number(m[1]) * 60 + Number(m[2]);
  return s >= 60 && s <= 3600 ? s : null;
}

export function formatCardioDuration(d: CardioDuration, lang: Lang = 'es'): string {
  if (d.type === 'time') return formatCardioTime(d.seconds);
  if (d.type === 'distance') return formatCardioDistance(d.meters, lang);
  return lang === 'es' ? 'Libre' : 'Open';
}

export function formatCardioTarget(t: CardioTarget, lang: Lang = 'es'): string | null {
  const range = (a: string | number, b: string | number) => (a === b ? `${a}` : `${a}–${b}`);
  switch (t.type) {
    case 'zone': return `Z${t.zone}`;
    case 'pace': return `${range(formatPace(t.from), formatPace(t.to))} /km`;
    case 'hr': return `${range(t.from, t.to)} ${lang === 'es' ? 'ppm' : 'bpm'}`;
    case 'rpe': return `RPE ${range(t.from, t.to)}`;
    default: return null;
  }
}

/** Resumen de una línea por nodo: `4 × (6 × (100 m Z5 + 1'30" Descanso) + 4' Descanso)`. */
export function describeCardioNode(node: CardioNode, sport: CardioSport, lang: Lang = 'es'): string {
  if (node.type === 'repeat') {
    return `${node.times} × (${node.steps.map((n) => describeCardioNode(n, sport, lang)).join(' + ')})`;
  }
  const label = node.note ?? cardioKindLabel(node.kind, sport, lang);
  const target = formatCardioTarget(node.target, lang);
  const measure = node.duration.type === 'open' ? null : formatCardioDuration(node.duration, lang);
  return [measure, label, target].filter(Boolean).join(' ');
}

export function describeCardioPlan(plan: CardioPlan, lang: Lang = 'es'): string[] {
  return plan.steps.map((n) => describeCardioNode(n, plan.sport, lang));
}

/** "12 km · ~1 h 12'" para tarjetas y encabezados. */
export function summarizeCardioPlan(plan: CardioPlan, lang: Lang = 'es'): string {
  const totals = cardioTotals(plan);
  const parts: string[] = [];
  if (totals.totalMeters) parts.push(formatCardioDistance(totals.totalMeters, lang));
  if (totals.estimatedSeconds) {
    const exact = totals.meters === 0 && totals.openSteps === 0;
    const rounded = exact ? totals.estimatedSeconds : Math.max(60, Math.round(totals.estimatedSeconds / 60) * 60);
    parts.push(`${exact ? '' : '~'}${formatCardioTime(rounded)}`);
  }
  if (parts.length === 0) {
    parts.push(lang === 'es'
      ? `${totals.segments} ${totals.segments === 1 ? 'paso' : 'pasos'}`
      : `${totals.segments} ${totals.segments === 1 ? 'step' : 'steps'}`);
  }
  return parts.join(' · ');
}

// ── Perfil de intensidad (gráfico de barras) ──────────────────────────────

export interface CardioProfileBar {
  key: string;
  kind: CardioStepKind;
  /** Ancho relativo: segundos estimados. */
  weight: number;
  /** Alto relativo, 0–1. */
  level: number;
}

const KIND_LEVEL: Record<CardioStepKind, number> = { warmup: 0.45, work: 0.75, recovery: 0.35, rest: 0.2, cooldown: 0.4 };

function targetLevel(kind: CardioStepKind, target: CardioTarget): number {
  if (target.type === 'zone') return 0.2 + target.zone * 0.16;
  if (target.type === 'rpe') return 0.2 + ((target.from + target.to) / 2) * 0.08;
  return KIND_LEVEL[kind];
}

export function cardioProfile(plan: CardioPlan): CardioProfileBar[] {
  return expandCardioPlan(plan).map((s) => ({
    key: s.key,
    kind: s.kind,
    level: Math.min(1, targetLevel(s.kind, s.target)),
    weight: s.duration.type === 'time'
      ? s.duration.seconds
      : s.duration.type === 'distance'
        ? Math.max(1, (s.duration.meters / 1000) * paceFor(s.target, plan.sport))
        : s.kind === 'work' ? 60 : 90,
  }));
}
