import type { WorkoutSessionExercise } from '../training/workoutSession';
import { sessionRecords } from '../training/records';
import type { LogVisibility } from '../types/database';

export type FollowState = 'none' | 'pending' | 'accepted';

/** Persona tal como la devuelven las funciones `social_*`: solo lo público. */
export interface SocialPerson {
  id: string;
  name: string | null;
  username: string;
  avatar_url: string | null;
  is_private: boolean;
  follow: FollowState;
  follows_me: boolean;
  reason?: 'follows_you' | 'coach' | 'client' | 'same_coach' | 'friends';
  /** En contactos: qué teléfono o email coincidió. */
  hash?: string;
}

export interface SocialProfile extends SocialPerson {
  bio: string | null;
  link: string | null;
  can_view: boolean;
  blocked: boolean;
  requested_me: boolean;
  followers: number;
  following: number;
  workouts: number;
  followed_by: string[];
  photos: { log_id: string; path: string }[];
  /** La comunidad de su plan, si tiene. */
  community?: { id: string; name: string; avatar_url: string | null } | null;
}

export const NOTIFY_KEYS = ['follow', 'like', 'comment', 'discussion', 'community'] as const;
export type NotifyKey = (typeof NOTIFY_KEYS)[number];

export interface SocialMe {
  user_id: string;
  username: string;
  name: string | null;
  avatar_url: string | null;
  bio: string | null;
  link: string | null;
  is_private: boolean;
  searchable: boolean;
  discoverable: boolean;
  show_suggestions: boolean;
  default_visibility: LogVisibility;
  /** El nombre de mi comunidad; sin ella no hay equipo con quien compartir. */
  team?: string | null;
  sex: 'male' | 'female' | 'other' | null;
  birthday: string | null;
  notify: Partial<Record<NotifyKey, boolean>>;
  followers: number;
  following: number;
  requests: number;
  workouts: number;
  unread: number;
}

export interface FeedWorkout {
  id: string;
  mine: boolean;
  at: string;
  date: string;
  title: string;
  type: string;
  user: { id: string; name: string | null; username: string | null; avatar_url: string | null };
  seconds: number;
  volume_kg: number | null;
  sets: number | null;
  visibility: LogVisibility;
  activity: string | null;
  distance: number | null;
  distance_unit: string | null;
  photo: string | null;
  /** Cómo le fue, en sus palabras. Solo llega en los propios. */
  note: string | null;
  exercises: WorkoutSessionExercise[];
  likes: number;
  liked: boolean;
  liked_by: { name: string | null; avatar_url: string | null }[];
  comments: number;
}

export interface SocialComment {
  id: string;
  body: string;
  at: string;
  audience: 'coach' | 'social';
  can_delete: boolean;
  user: FeedWorkout['user'];
}

export interface SocialNotice {
  id: string;
  kind: 'follow' | 'request' | 'accepted' | 'like' | 'comment' | 'discussion';
  at: string;
  read: boolean;
  user: SocialPerson;
  log_id: string | null;
  title: string | null;
  log_mine: boolean | null;
}

export interface WeekTotals {
  /** Lunes de esa semana (YYYY-MM-DD). */
  week: string;
  seconds: number;
  volume_kg: number;
  reps: number;
  workouts: number;
}

interface CompareTotals { workouts: number; seconds: number; volume_kg: number; sets: number }
export interface SocialComparison {
  me: CompareTotals | null;
  them: CompareTotals | null;
  exercises: {
    exercise_id: string;
    name: string;
    name_es: string | null;
    name_en: string | null;
    image_url: string | null;
    my_kg: number;
    my_reps: number;
    their_kg: number;
    their_reps: number;
  }[];
}

/** Series con al menos un récord: lo mismo que se cuenta en el resumen del entrenamiento. */
export function countRecords(exercises: WorkoutSessionExercise[]): number {
  return exercises.reduce((sum, exercise) => sum + [...sessionRecords(exercise).values()].reduce((n, kinds) => n + kinds.length, 0), 0);
}

export const USERNAME_PATTERN = /^[a-z0-9._]{3,30}$/;

/** Lo que se tipea en "usuario", sin acentos, espacios ni símbolos que no van. */
export function cleanUsername(text: string): string {
  return text.normalize('NFD').toLowerCase().replace(/[^a-z0-9._]/g, '').slice(0, 30);
}

/** `instagram.com/ana` → `https://instagram.com/ana`. null = vacío; undefined = no es un link. */
export function cleanLink(text: string): string | null | undefined {
  const value = text.trim();
  if (!value) return null;
  const url = /^https?:\/\//i.test(value) ? value : `https://${value}`;
  return /^https?:\/\/[^\s/]+\.[^\s/]{2,}(\/\S*)?$/i.test(url) && url.length <= 200 ? url : undefined;
}

/**
 * Con qué se compara un teléfono o email de la agenda. Del teléfono, los últimos
 * 9 dígitos: "11 5555-1234", "+54 9 11 5555 1234" y "011 5555 1234" son el mismo.
 * Tiene que dar lo mismo que `social_contacts` en la base.
 */
export function contactKey(value: string): string | null {
  if (value.includes('@')) return value.trim().toLowerCase() || null;
  const digits = value.replace(/\D/g, '');
  return digits.length >= 9 ? digits.slice(-9) : null;
}
