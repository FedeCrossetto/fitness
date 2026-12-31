import { supabase } from '../lib/supabase';

export interface CommunityPerson {
  id: string;
  name: string | null;
  username: string | null;
  avatar_url: string | null;
  coach: boolean;
}

/** La comunidad de quienes entrenan con un plan del mismo entrenador. */
export interface Community {
  id: string;
  name: string;
  description: string | null;
  avatar_url: string | null;
  trainer_id: string;
  /** La administro yo. */
  mine: boolean;
  unread: number;
  /** El entrenador primero. */
  people: CommunityPerson[];
}

export async function fetchCommunity(): Promise<Community | null> {
  const client = supabase as unknown as { rpc: (fn: string) => PromiseLike<{ data: unknown; error: { message: string } | null }> };
  const { data, error } = await client.rpc('my_community');
  if (error) throw new Error(error.message);
  return data as Community | null;
}

/** Solo el entrenador. No vuelve a entrar sola al renovar el plan: hay que sumarla desde el panel. */
export async function removeFromCommunity(communityId: string, userId: string): Promise<void> {
  const { error } = await supabase.from('community_members').delete().eq('community_id', communityId).eq('user_id', userId);
  if (error) throw error;
}

/** El propio, o cualquiera si es el entrenador. */
export async function deleteCommunityMessage(id: string): Promise<boolean> {
  const { data, error } = await supabase.from('community_messages').delete().eq('id', id).select('id');
  return !error && (data?.length ?? 0) > 0;
}
