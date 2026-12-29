import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { addIncomingMessage, confirmSentMessage, i, pendingMessageId } from '@reset-fitness/shared';
import { ChatView, type ChatLine } from '../../components/chat/ChatView';
import { AppText, Button } from '../../components/common';
import { useAppActive } from '../../hooks/useAppActive';
import { supabase } from '../../lib/supabase';
import { openPlans } from '../../navigation/navigationRef';
import { useHasCoach } from '../../stores/accessStore';
import { useAuthStore } from '../../stores/authStore';
import { useTranslation } from '../../stores/i18nStore';
import { useInboxStore } from '../../stores/inboxStore';
import { useUiStore } from '../../stores/uiStore';
import { layout, spacing, useTheme } from '../../theme';
import type { MessageRow } from '../../types/database';
import type { HomeStackParamList } from '../../types/navigation';

type Props = NativeStackScreenProps<HomeStackParamList, 'CoachChat'>;

/** Mensajes que se traen al abrir: los más nuevos. */
const HISTORY = 500;

/** Charla uno a uno: quien entrena con su entrenador, o el entrenador con el alumno que llega en los parámetros. */
export function CoachChatScreen({ route }: Props): React.JSX.Element {
  const { colors } = useTheme();
  const { t } = useTranslation();
  const insets = useSafeAreaInsets();
  const userId = useAuthStore((s) => s.session?.user.id);
  const coach = useInboxStore((s) => s.threads.find((thread) => thread.kind === 'coach'));
  const hasCoach = useHasCoach();
  const client = route.params;
  const chatId = client?.clientId ?? userId;
  const role: MessageRow['sender_role'] = client ? 'trainer' : 'client';
  // El chat viene con los planes con entrenador. Los mensajes de antes se siguen viendo.
  const locked = !client && !hasCoach;

  const [messages, setMessages] = useState<MessageRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [failed, setFailed] = useState(false);

  const markRead = useCallback(async () => {
    if (!chatId) return;
    await supabase.from('messages').update({ read: true }).eq('client_id', chatId).neq('sender_role', role).eq('read', false);
    void useInboxStore.getState().loadInbox();
  }, [chatId, role]);

  const load = useCallback(async () => {
    if (!chatId) return;
    const { data, error } = await supabase.from('messages').select('*').eq('client_id', chatId).order('created_at', { ascending: false }).limit(HISTORY);
    setLoading(false);
    setFailed(!!error);
    if (error) return;
    setMessages((data as MessageRow[]).reverse());
    void markRead();
  }, [chatId, markRead]);

  useFocusEffect(useCallback(() => { void load(); }, [load]));
  // Con la app en segundo plano no llegan los mensajes en vivo.
  useAppActive(() => void load());

  useEffect(() => {
    if (!chatId) return;
    const channel = supabase
      .channel(`messages-${chatId}`)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'messages', filter: `client_id=eq.${chatId}` }, (payload) => {
        const message = payload.new as MessageRow;
        if (payload.eventType === 'UPDATE') {
          setMessages((prev) => prev.map((item) => (item.id === message.id ? message : item)));
        } else if (payload.eventType === 'INSERT') {
          setMessages((prev) => addIncomingMessage(prev, message, message.sender_role === role));
          if (message.sender_role !== role) void markRead();
        }
      })
      .subscribe();
    return () => { void supabase.removeChannel(channel); };
  }, [chatId, role, markRead]);

  const onSend = async (content: string): Promise<boolean> => {
    if (!chatId) return false;
    const pending: MessageRow = { id: pendingMessageId(), client_id: chatId, content, sender_role: role, read: false, created_at: new Date().toISOString() };
    setMessages((prev) => [...prev, pending]);
    const { data, error } = await supabase.from('messages').insert({ client_id: chatId, content, sender_role: role }).select().single();
    if (error || !data) {
      setMessages((prev) => prev.filter((item) => item.id !== pending.id));
      useUiStore.getState().showToast('error', t.messages.send_error);
      return false;
    }
    setMessages((prev) => confirmSentMessage(prev, pending.id, data as MessageRow));
    return true;
  };

  const lines = useMemo<ChatLine[]>(() => messages.map((message) => {
    const own = message.sender_role === role;
    return { id: message.id, text: message.content, at: message.created_at, own, read: own ? !!message.read : undefined };
  }), [messages, role]);

  const name = client ? client.name ?? t.messages.client : coach?.name ?? t.messages.my_coach;
  return (
    <ChatView
      title={name}
      subtitle={client ? t.messages.client : locked ? t.social.reason_coach_free : t.social.reason_coach}
      avatarUrl={(client ? client.avatarUrl : coach?.avatarUrl) ?? null}
      lines={lines}
      loading={loading}
      failed={failed}
      onRetry={() => void load()}
      empty={locked ? t.plans.reason.chat : client ? t.messages.empty_client : t.messages.empty_coach}
      placeholder={client ? i(t.messages.write_to, { name: name.split(' ')[0]! }) : t.messages.write_coach}
      onSend={onSend}
      footer={locked ? (
        <View style={[styles.locked, { paddingBottom: insets.bottom + spacing.md }]}>
          {messages.length > 0 ? <AppText variant="body13" color={colors.text.secondary} align="center">{t.plans.reason.chat}</AppText> : null}
          <Button label={t.plans.see} onPress={() => openPlans({ view: 'coach', reason: 'chat' })} fullWidth />
        </View>
      ) : undefined}
    />
  );
}

const styles = StyleSheet.create({
  locked: { gap: spacing.sm, paddingHorizontal: layout.screenPadding, paddingTop: spacing.sm },
});
