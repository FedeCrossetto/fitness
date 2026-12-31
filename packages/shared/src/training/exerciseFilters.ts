import type { BodyZoneId } from './bodyZones';

export const EQUIPMENT_KINDS = ['none', 'barbell', 'dumbbell', 'kettlebell', 'machine', 'cable', 'band', 'suspension', 'other'] as const;
export type EquipmentKind = (typeof EQUIPMENT_KINDS)[number];

export const EQUIPMENT_LABELS: Record<EquipmentKind, { es: string; en: string }> = {
  none: { es: 'Sin equipo', en: 'None' },
  barbell: { es: 'Barra', en: 'Barbell' },
  dumbbell: { es: 'Mancuerna', en: 'Dumbbell' },
  kettlebell: { es: 'Pesa rusa', en: 'Kettlebell' },
  machine: { es: 'Máquina', en: 'Machine' },
  cable: { es: 'Polea', en: 'Cable' },
  band: { es: 'Banda elástica', en: 'Resistance band' },
  suspension: { es: 'Suspensión', en: 'Suspension' },
  other: { es: 'Otro', en: 'Other' },
};

const BY_WORD: [RegExp, EquipmentKind][] = [
  [/suspension|\btrx\b/, 'suspension'],
  [/kettlebell/, 'kettlebell'],
  [/dumbbell|mancuerna/, 'dumbbell'],
  [/\bbands?\b|resistance/, 'band'],
  [/machine|smith|pec deck|iso-lateral|treadmill|elliptical|air bike|spinning|assisted/, 'machine'],
  [/cable|pulldown|pushdown|pressdown/, 'cable'],
  [/barbell|e-z curl|ez bar|landmine|t-bar|t bar|zercher|pendlay/, 'barbell'],
  [/body ?only|bodyweight|peso corporal|barra fija/, 'none'],
  [/\bbarra\b/, 'barbell'],
  [/weighted/, 'other'],
];

/** Cómo se guarda el equipo que eligió el entrenador: vale más que lo que diga el nombre. */
export const equipmentTag = (kind: EquipmentKind): string => `kind:${kind}`;

/** Con qué se hace: lo que el nombre en inglés aclara entre paréntesis, la etiqueta del catálogo o el resto del nombre. */
export function equipmentKind(equipment: string[] | null | undefined, name: string): EquipmentKind {
  const find = (text: string) => BY_WORD.find(([pattern]) => pattern.test(text.toLowerCase()))?.[1];
  const tags = equipment ?? [];
  const chosen = EQUIPMENT_KINDS.find((kind) => tags.includes(equipmentTag(kind)));
  if (chosen) return chosen;
  const tagged = find(/\(([^)]*)\)/.exec(name)?.[1] ?? '') ?? find(tags.join(' ')) ?? find(name);
  if (tagged) return tagged;
  // Una barra de dominadas o un banco no es "equipo" para quien filtra.
  if (tags.length > 0 && !tags.every((tag) => /pull-up bar|bench/i.test(tag))) return 'other';
  return (/plate|ball|rope|sled|tire|box|weighted|walk|farmer/i.test(name) ? 'other' : 'none');
}

export type MuscleSection = 'upper' | 'lower' | 'other';

/** `value` es como figura en `target_muscles`; `zone`, la zona del cuerpo que se pinta. */
export const MUSCLE_FILTERS: { value: string; es: string; en: string; section: MuscleSection; zone: BodyZoneId | null }[] = [
  { value: 'Abdominales', es: 'Abdominales', en: 'Abdominals', section: 'upper', zone: 'abdominales' },
  { value: 'Antebrazos', es: 'Antebrazos', en: 'Forearms', section: 'upper', zone: 'antebrazos' },
  { value: 'Biceps', es: 'Bíceps', en: 'Biceps', section: 'upper', zone: 'biceps' },
  { value: 'Cuello', es: 'Cuello', en: 'Neck', section: 'upper', zone: null },
  { value: 'Dorsales', es: 'Dorsales', en: 'Lats', section: 'upper', zone: 'dorsales' },
  { value: 'Espalda alta', es: 'Espalda alta', en: 'Upper back', section: 'upper', zone: 'dorsales' },
  { value: 'Hombros', es: 'Hombros', en: 'Shoulders', section: 'upper', zone: 'deltoides' },
  { value: 'Lumbares', es: 'Lumbares', en: 'Lower back', section: 'upper', zone: 'lumbar' },
  { value: 'Oblicuos', es: 'Oblicuos', en: 'Obliques', section: 'upper', zone: 'oblicuos' },
  { value: 'Pecho', es: 'Pecho', en: 'Chest', section: 'upper', zone: 'pecho' },
  { value: 'Trapecios', es: 'Trapecios', en: 'Traps', section: 'upper', zone: 'trapecios' },
  { value: 'Triceps', es: 'Tríceps', en: 'Triceps', section: 'upper', zone: 'triceps' },
  { value: 'Abductores', es: 'Abductores', en: 'Abductors', section: 'lower', zone: null },
  { value: 'Aductores', es: 'Aductores', en: 'Adductors', section: 'lower', zone: null },
  { value: 'Cuadriceps', es: 'Cuádriceps', en: 'Quadriceps', section: 'lower', zone: 'cuadriceps' },
  { value: 'Flexores de cadera', es: 'Flexores de cadera', en: 'Hip flexors', section: 'lower', zone: null },
  { value: 'Gemelos', es: 'Gemelos', en: 'Calves', section: 'lower', zone: 'gemelos' },
  { value: 'Gluteos', es: 'Glúteos', en: 'Glutes', section: 'lower', zone: 'gluteos' },
  { value: 'Isquiotibiales', es: 'Isquiotibiales', en: 'Hamstrings', section: 'lower', zone: 'isquiotibiales' },
  { value: 'Tibiales', es: 'Tibiales', en: 'Shins', section: 'lower', zone: null },
  { value: 'Cardio', es: 'Cardio', en: 'Cardio', section: 'other', zone: null },
  { value: 'Cuerpo completo', es: 'Cuerpo completo', en: 'Full body', section: 'other', zone: null },
];

/** Parte del catálogo trae los músculos secundarios en inglés o con el nombre anatómico. */
const MUSCLE_ALIASES: Record<string, { es: string; en: string }> = Object.fromEntries([
  ...MUSCLE_FILTERS.flatMap((muscle) => [muscle.value, muscle.en].map((name) => [name.toLowerCase(), muscle])),
  ...([['abs', 'Abdominales'], ['quads', 'Cuadriceps'], ['middle back', 'Espalda alta'], ['trapezius', 'Trapecios'], ['obliquus externus abdominis', 'Oblicuos']] as const)
    .map(([alias, value]) => [alias, MUSCLE_FILTERS.find((muscle) => muscle.value === value)]),
  ['serratus anterior', { es: 'Serrato', en: 'Serratus' }],
  ['brachialis', { es: 'Braquial', en: 'Brachialis' }],
]);

/** Nombre del músculo como se muestra (con acentos, o en inglés). */
export function muscleName(value: string, language: 'es' | 'en'): string {
  return MUSCLE_ALIASES[value.toLowerCase()]?.[language] ?? value;
}

export interface FilterableExercise { name: string; search: string; equipment: EquipmentKind; muscles: string[] }

/** Texto para buscar sin acentos ni mayúsculas, en los dos idiomas. */
export const searchText = (...names: (string | null | undefined)[]): string =>
  names.filter(Boolean).join(' ').normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();

/** ¿Aparecen todas las palabras buscadas, en cualquier orden? */
export function matchesSearch(query: string, ...names: (string | null | undefined)[]): boolean {
  const text = searchText(...names);
  return searchText(query).split(/\s+/).filter(Boolean).every((word) => text.includes(word));
}

export function filterExercises<T extends FilterableExercise>(list: T[], filters: { query?: string; equipment?: EquipmentKind | null; muscle?: string | null }): T[] {
  const words = searchText(filters.query ?? '').split(/\s+/).filter(Boolean);
  return list.filter((item) =>
    (!filters.equipment || item.equipment === filters.equipment)
    && (!filters.muscle || item.muscles.includes(filters.muscle))
    && words.every((word) => item.search.includes(word)));
}
