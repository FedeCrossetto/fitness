import type { FeedWorkout, FollowState, SocialComment, SocialComparison, SocialMe, SocialNotice, SocialPerson, SocialProfile, WeekTotals } from '@reset-fitness/shared';
import { anyClient, supabase } from '../lib/supabase';
import { signedUrl } from './storage';

/** Las funciones social_* devuelven jsonb: el tipo lo ponemos acá. Tira error si falla. */
async function call<T>(name: string, args: Record<string, unknown> = {}): Promise<T> {
  const client = supabase as unknown as { rpc: (fn: string, args: object) => PromiseLike<{ data: unknown; error: { message: string } | null }> };
  const { data, error } = await client.rpc(name, args);
  if (error) throw new Error(error.message);
  return data as T;
}

export type PeopleKind = 'search' | 'suggestions' | 'followers' | 'following' | 'requests' | 'blocked';
export type FeedScope = 'me' | 'user' | 'following' | 'discover' | 'team';

export const fetchMe = () => call<SocialMe>('social_me');
export const fetchPeople = (kind: PeopleKind, options: { query?: string; userId?: string } = {}) =>
  call<SocialPerson[]>('social_people', { p_kind: kind, p_query: options.query ?? null, p_user: options.userId ?? null });
/** A quienes les pedí seguir y todavía no aceptaron. */
export const fetchSentRequests = () => call<SocialPerson[]>('social_sent_requests');
export const fetchProfile = (userId: string) => call<SocialProfile | null>('social_profile', { p_user: userId });
export const fetchWeekly = (userId: string, weeks: number) => call<WeekTotals[]>('social_weekly', { p_user: userId, p_weeks: weeks });
export const fetchComparison = (userId: string) => call<SocialComparison | null>('social_compare', { p_user: userId });
export const fetchFeed = (scope: FeedScope, options: { userId?: string; before?: FeedWorkout; limit?: number }) =>
  call<FeedWorkout[]>('social_feed', {
    p_scope: scope, p_user: options.userId ?? null, p_before: options.before?.at ?? null, p_before_id: options.before?.id ?? null, p_limit: options.limit ?? 10,
  });
export const fetchSharedWorkout = async (logId: string): Promise<FeedWorkout | null> => (await call<FeedWorkout[]>('social_feed', { p_scope: 'log', p_log: logId }))[0] ?? null;

export const follow = (userId: string) => call<Exclude<FollowState, 'none'>>('social_follow', { p_user: userId });
export const unfollow = (userId: string) => call<void>('social_unfollow', { p_user: userId });
/** Con false rechaza la solicitud, o saca a alguien que ya te seguía. */
export const respondFollower = (userId: string, accept: boolean) => call<void>('social_respond', { p_user: userId, p_accept: accept });
export const setBlocked = (userId: string, blocked: boolean) => call<void>('social_block', { p_user: userId, p_block: blocked });
export const reportUser = (userId: string, reason: string) => call<void>('social_report', { p_user: userId, p_reason: reason });

export const setLiked = (logId: string, liked: boolean) => call<void>('social_like', { p_log: logId, p_like: liked });
export const fetchComments = (logId: string) => call<SocialComment[]>('social_comments', { p_log: logId });
export const addComment = (logId: string, body: string, audience: SocialComment['audience']) => call<void>('social_comment', { p_log: logId, p_body: body, p_audience: audience });
export const deleteComment = (id: string) => call<void>('social_delete_comment', { p_id: id });

export const fetchNotices = () => call<SocialNotice[]>('social_inbox', { p_mark_read: true });
export const matchContacts = (hashes: string[]) => call<SocialPerson[]>('social_contacts', { p_hashes: hashes });

export type SocialSettings = Partial<Pick<SocialMe, 'username' | 'bio' | 'link' | 'is_private' | 'searchable' | 'discoverable' | 'show_suggestions' | 'default_visibility' | 'sex' | 'birthday' | 'notify'>>;

export async function saveSocialSettings(userId: string, patch: SocialSettings): Promise<'ok' | 'username_taken' | 'error'> {
  const { error } = await anyClient.from('social_profiles').update(patch as never).eq('user_id', userId);
  if (!error) return 'ok';
  return error.code === '23505' ? 'username_taken' : 'error';
}

const photoUrls = new Map<string, { url: Promise<string | null>; until: number }>();

/** Foto de un entrenamiento (bucket privado). La URL firmada se reusa mientras dura. */
export function workoutPhotoUrl(path: string): Promise<string | null> {
  const cached = photoUrls.get(path);
  if (cached && cached.until > Date.now()) return cached.url;
  const url = signedUrl('progress-photos', path);
  photoUrls.set(path, { url, until: Date.now() + 50 * 60_000 });
  void url.then((value) => { if (!value) photoUrls.delete(path); });
  return url;
}
