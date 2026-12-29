import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { useFocusEffect } from '@react-navigation/native';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { addIncomingMessage, confirmSentMessage, pendingMessageId } from '@reset-fitness/shared';
import { ChatView, type ChatLine } from '../../components/chat/ChatView';
import { useAppActive } from '../../hooks/useAppActive';
import { supabase } from '../../lib/supabase';
import { useAuthStore } from '../../stores/authStore';
import { useTranslation } from '../../stores/i18nStore';
import { useInboxStore } from '../../stores/inboxStore';
import { useUiStore } from '../../stores/uiStore';
import type { CommunityMessageRow, ProfileRow } from '../../types/database';
import type { HomeStackParamList } from '../../types/navigation';

type Props = NativeStackScreenProps<HomeStackParamList, 'CommunityChat'>;
type Sender = Pick<ProfileRow, 'id' | 'full_name' | 'avatar_url'>;

/** Mensajes que se traen al abrir: los más nuevos. */
const HISTORY = 500;

export function CommunityChatScreen({ route }: Props): React.JSX.Element {
  const { communityId, communityName, communityAvatarUrl } = route.params;
  const { t } = useTranslation();
  const userId = useAuthStore((s) => s.session?.user.id);
  const isTrainer = useAuthStore((s) => s.profile?.role === 'trainer');

  const [messages, setMessages] = useState<CommunityMessageRow[]>([]);
  const [senders, setSenders] = useState<Record<string, Sender>>({});
  const [loading, setLoading] = useState(true);
  const [failed, setFailed] = useState(false);

  const loadSenders = useCallback(async (rows: CommunityMessageRow[]) => {
    const ids = [...new Set(rows.map((row) => row.sender_id).filter((id): id is string => !!id && id !== userId))];
    if (ids.length === 0) return;
    const { data } = await supabase.from('profiles').select('id, full_name, avatar_url').in('id', ids);
    setSenders((prev) => ({ ...prev, ...Object.fromEntries(((data ?? []) as Sender[]).map((sender) => [sender.id, sender])) }));
  }, [userId]);

  const markRead = useCallback(async () => {
    if (!userId) return;
    const now = new Date().toISOString();
    if (isTrainer) await supabase.from('communities').update({ trainer_last_read_at: now }).eq('id', communityId);
    else await supabase.from('community_members').update({ last_read_at: now }).eq('community_id', communityId).eq('user_id', userId);
    void useInboxStore.getState().loadInbox();
  }, [communityId, userId, isTrainer]);

  const load = useCallback(async () => {
    const { data, error } = await supabase.from('community_messages').select('*').eq('community_id', communityId).order('created_at', { ascending: false }).limit(HISTORY);
    setLoading(false);
    setFailed(!!error);
    if (error) return;
    const rows = (data as CommunityMessageRow[]).reverse();
    setMessages(rows);
    void loadSenders(rows);
    void markRead();
  }, [communityId, loadSenders, markRead]);

  useFocusEffect(useCallback(() => { void load(); }, [load]));
  // Con la app en segundo plano no llegan los mensajes en vivo.
  useAppActive(() => void load());

  useEffect(() => {
    const channel = supabase
      .channel(`community-${communityId}`)
      .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'community_messages', filter: `community_id=eq.${communityId}` }, (payload) => {
        const message = payload.new as CommunityMessageRow;
        setMessages((prev) => addIncomingMessage(prev, message, message.sender_id === userId));
        void loadSenders([message]);
        void markRead();
      })
      .subscribe();
    return () => { void supabase.removeChannel(channel); };
  }, [communityId, userId, loadSenders, markRead]);

  const onSend = async (content: string): Promise<boolean> => {
    if (!userId) return false;
    const pending: CommunityMessageRow = { id: pendingMessageId(), community_id: communityId, sender_id: userId, content, kind: 'user', created_at: new Date().toISOString() };
    setMessages((prev) => [...prev, pending]);
    const { data, error } = await supabase.from('community_messages').insert({ community_id: communityId, sender_id: userId, content, kind: 'user' }).select().single();
    if (error || !data) {
      setMessages((prev) => prev.filter((item) => item.id !== pending.id));
      useUiStore.getState().showToast('error', t.messages.send_error);
      return false;
    }
    setMessages((prev) => confirmSentMessage(prev, pending.id, data as CommunityMessageRow));
    return true;
  };

  const lines = useMemo<ChatLine[]>(() => messages.map((message) => {
    const own = message.sender_id === userId;
    const sender = message.sender_id ? senders[message.sender_id] : undefined;
    return {
      id: message.id,
      text: message.content,
      at: message.created_at,
      own,
      system: message.kind !== 'user',
      sender: own ? undefined : { id: message.sender_id ?? '', name: sender?.full_name ?? t.messages.member, avatarUrl: sender?.avatar_url ?? null },
    };
  }), [messages, senders, userId, t]);

  return (
    <ChatView
      group
      title={communityName ?? t.messages.group}
      subtitle={t.messages.group_chat}
      avatarUrl={communityAvatarUrl ?? null}
      lines={lines}
      loading={loading}
      failed={failed}
      onRetry={() => void load()}
      empty={t.messages.empty_group}
      placeholder={t.messages.write}
      onSend={onSend}
    />
  );
}
