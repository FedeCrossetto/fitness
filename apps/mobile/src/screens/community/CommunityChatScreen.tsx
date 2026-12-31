import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Alert } from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { addIncomingMessage, confirmSentMessage, pendingMessageId } from '@reset-fitness/shared';
import { ChatView, type ChatLine } from '../../components/chat/ChatView';
import { useAppActive } from '../../hooks/useAppActive';
import { hapticWarning } from '../../lib/haptics';
import { supabase } from '../../lib/supabase';
import { deleteCommunityMessage } from '../../services/community';
import { fetchPeople } from '../../services/social';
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

export function CommunityChatScreen({ navigation, route }: Props): React.JSX.Element {
  const { communityId, communityName, communityAvatarUrl, auto = false } = route.params;
  const { t } = useTranslation();
  const userId = useAuthStore((s) => s.session?.user.id);
  const isTrainer = useAuthStore((s) => s.profile?.role === 'trainer');

  const [messages, setMessages] = useState<CommunityMessageRow[]>([]);
  const [senders, setSenders] = useState<Record<string, Sender>>({});
  const [loading, setLoading] = useState(true);
  const [failed, setFailed] = useState(false);
  const [blocked, setBlocked] = useState<Set<string>>(new Set());

  // Lo que escribe alguien a quien bloqueé no se muestra.
  useEffect(() => { void fetchPeople('blocked').then((people) => setBlocked(new Set(people.map((person) => person.id)))).catch(() => undefined); }, []);

  const loadSenders = useCallback(async (rows: CommunityMessageRow[]) => {
    if (!rows.some((row) => row.sender_id && row.sender_id !== userId)) return;
    const { data } = await supabase.rpc('community_people', { p_community: communityId });
    setSenders((prev) => ({ ...prev, ...Object.fromEntries(((data ?? []) as Sender[]).map((sender) => [sender.id, sender])) }));
  }, [communityId, userId]);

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
      .on('postgres_changes', { event: 'DELETE', schema: 'public', table: 'community_messages' }, (payload) => {
        const { id } = payload.old as Partial<CommunityMessageRow>;
        setMessages((prev) => prev.filter((message) => message.id !== id));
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

  const remove = (line: ChatLine) => {
    if (line.system || !(line.own || isTrainer)) return;
    hapticWarning();
    Alert.alert(t.community.delete_message_q, line.text.length > 90 ? `${line.text.slice(0, 87)}…` : line.text, [
      { text: t.ui.cancel, style: 'cancel' },
      {
        text: t.social.delete, style: 'destructive',
        onPress: () => void deleteCommunityMessage(line.id).then((ok) => {
          if (ok) setMessages((prev) => prev.filter((message) => message.id !== line.id));
          else useUiStore.getState().showToast('error', t.social.action_error);
        }),
      },
    ]);
  };

  const lines = useMemo<ChatLine[]>(() => messages.filter((message) => !message.sender_id || !blocked.has(message.sender_id)).map((message) => {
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
  }), [messages, blocked, senders, userId, t]);

  return (
    <ChatView
      group
      title={communityName ?? t.messages.group}
      subtitle={auto ? t.community.chat_sub : t.messages.group_chat}
      avatarUrl={communityAvatarUrl ?? null}
      lines={lines}
      loading={loading}
      failed={failed}
      onRetry={() => void load()}
      empty={t.messages.empty_group}
      placeholder={t.messages.write}
      onSend={onSend}
      onHeader={auto ? () => navigation.navigate('Community', undefined, { pop: true }) : undefined}
      onSender={(id) => navigation.push('UserProfile', { userId: id })}
      onHold={remove}
    />
  );
}
