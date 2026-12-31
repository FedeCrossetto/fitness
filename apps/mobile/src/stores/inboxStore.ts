import { create } from 'zustand';
import type { RealtimeChannel } from '@supabase/supabase-js';
import { supabase } from '../lib/supabase';
import { isAfterTimestamp } from '../lib/timestamps';
import type { CommunityMessageRow, CommunityRow, MessageRow, ProfileRow } from '../types/database';
import { useAuthStore } from './authStore';

export interface InboxThread {
  key: string;
  /** coach: quien entrena, con su entrenador. client: el entrenador, con un alumno. */
  kind: 'coach' | 'client' | 'group';
  /** El alumno o el grupo. */
  id?: string;
  name: string | null;
  avatarUrl: string | null;
  lastMessage: string | null;
  lastAt: string | null;
  unread: number;
  /** Grupo de quienes tienen plan. */
  auto?: boolean;
}

interface InboxState {
  threads: InboxThread[];
  loading: boolean;
  failed: boolean;
  totalUnread: number;
  loadInbox: () => Promise<void>;
  subscribeInbox: () => () => void;
  reset: () => void;
}

interface Me {
  id: string;
  trainerId: string | null;
  isTrainer: boolean;
}

function whoAmI(): Me | null {
  const { session, profile } = useAuthStore.getState();
  return session && profile ? { id: session.user.id, trainerId: profile.trainer_id, isTrainer: profile.role === 'trainer' } : null;
}

async function coachThread(me: Me): Promise<InboxThread> {
  const [{ data: coach }, { data: last, error }, { count }] = await Promise.all([
    supabase.from('profiles').select('full_name, avatar_url').eq('id', me.trainerId ?? me.id).maybeSingle(),
    supabase.from('messages').select('content, created_at').eq('client_id', me.id).order('created_at', { ascending: false }).limit(1),
    supabase.from('messages').select('id', { count: 'exact', head: true }).eq('client_id', me.id).eq('sender_role', 'trainer').eq('read', false),
  ]);
  if (error) throw error;
  const known = me.trainerId ? coach : null;
  return {
    key: 'coach',
    kind: 'coach',
    name: known?.full_name ?? null,
    avatarUrl: known?.avatar_url ?? null,
    lastMessage: last?.[0]?.content ?? null,
    lastAt: last?.[0]?.created_at ?? null,
    unread: count ?? 0,
  };
}

async function clientThreads(me: Me): Promise<InboxThread[]> {
  const [{ data: clients, error }, { data: messages, error: failed }] = await Promise.all([
    supabase.from('profiles').select('id, full_name, avatar_url').eq('trainer_id', me.id),
    supabase.from('messages').select('client_id, content, created_at, sender_role, read').order('created_at', { ascending: false }),
  ]);
  if (error || failed) throw error ?? failed;
  return ((clients ?? []) as Pick<ProfileRow, 'id' | 'full_name' | 'avatar_url'>[]).map((client) => {
    const chat = ((messages ?? []) as MessageRow[]).filter((message) => message.client_id === client.id);
    return {
      key: `client:${client.id}`,
      kind: 'client',
      id: client.id,
      name: client.full_name,
      avatarUrl: client.avatar_url,
      lastMessage: chat[0]?.content ?? null,
      lastAt: chat[0]?.created_at ?? null,
      unread: chat.filter((message) => message.sender_role === 'client' && !message.read).length,
    };
  });
}

async function groupThreads(me: Me): Promise<InboxThread[]> {
  const seen = new Map<string, string | null>();
  if (!me.isTrainer) {
    const { data, error } = await supabase.from('community_members').select('community_id, last_read_at').eq('user_id', me.id);
    if (error) throw error;
    for (const row of data ?? []) seen.set(row.community_id, row.last_read_at);
    if (seen.size === 0) return [];
  }
  const active = supabase.from('communities').select('*').eq('is_active', true);
  const { data, error } = await (me.isTrainer ? active.eq('trainer_id', me.id) : active.in('id', [...seen.keys()]));
  if (error) throw error;
  const groups = (data ?? []) as CommunityRow[];
  if (groups.length === 0) return [];
  const { data: messages } = await supabase
    .from('community_messages')
    .select('community_id, sender_id, kind, content, created_at')
    .in('community_id', groups.map((group) => group.id))
    .order('created_at', { ascending: false });
  return groups.map((group) => {
    const chat = ((messages ?? []) as CommunityMessageRow[]).filter((message) => message.community_id === group.id);
    const since = (me.isTrainer ? group.trainer_last_read_at : seen.get(group.id)) ?? '1970-01-01T00:00:00Z';
    return {
      key: `group:${group.id}`,
      kind: 'group',
      id: group.id,
      name: group.name,
      avatarUrl: group.avatar_url,
      auto: group.auto_plan,
      lastMessage: chat[0]?.content ?? null,
      lastAt: chat[0]?.created_at ?? null,
      unread: chat.filter((message) => message.kind === 'user' && message.sender_id !== me.id && isAfterTimestamp(message.created_at, since)).length,
    };
  });
}

/** Primero lo último que se habló; lo que no tiene mensajes, por nombre. */
const byRecent = (a: InboxThread, b: InboxThread) => (b.lastAt ?? '').localeCompare(a.lastAt ?? '') || (a.name ?? '').localeCompare(b.name ?? '');

let inboxChannel: RealtimeChannel | null = null;

function closeChannel(): void {
  if (inboxChannel) void supabase.removeChannel(inboxChannel);
  inboxChannel = null;
}

export const useInboxStore = create<InboxState>((set, get) => ({
  threads: [],
  loading: false,
  failed: false,
  totalUnread: 0,

  loadInbox: async () => {
    const me = whoAmI();
    if (!me) return;
    set({ loading: true, failed: false });
    try {
      const [direct, groups] = await Promise.all([me.isTrainer ? clientThreads(me) : coachThread(me), groupThreads(me)]);
      const threads = Array.isArray(direct) ? [...direct, ...groups].sort(byRecent) : [direct, ...groups.sort(byRecent)];
      if (whoAmI()?.id !== me.id) return;
      set({ threads, totalUnread: threads.reduce((sum, thread) => sum + thread.unread, 0), loading: false });
    } catch {
      set({ loading: false, failed: true });
    }
  },

  subscribeInbox: () => {
    closeChannel();
    const me = whoAmI();
    if (!me) return closeChannel;
    const refresh = () => { void get().loadInbox(); };
    const mine = me.isTrainer ? {} : { filter: `client_id=eq.${me.id}` };
    inboxChannel = supabase
      .channel(`inbox-${me.id}`)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'messages', ...mine }, refresh)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'community_messages' }, refresh)
      .subscribe();
    return closeChannel;
  },

  reset: () => {
    closeChannel();
    set({ threads: [], loading: false, failed: false, totalUnread: 0 });
  },
}));
