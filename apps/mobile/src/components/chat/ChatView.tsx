import React, { useMemo, useState } from 'react';
import { FlatList, KeyboardAvoidingView, Pressable, StyleSheet, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useNavigation } from '@react-navigation/native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { dayLabel, formatTime, toISODate } from '../../lib/dates';
import { useTranslation } from '../../stores/i18nStore';
import { Colors, layout, radius, spacing, useTheme, useThemedStyles } from '../../theme';
import { AppText } from '../common/AppText';
import { Avatar } from '../common/Avatar';
import { Composer } from '../common/Composer';
import { EmptyState } from '../common/EmptyState';
import { ErrorState } from '../common/ErrorState';
import { IconButton } from '../common/IconButton';
import { CardSkeleton } from '../common/Skeleton';

export interface ChatLine {
  id: string;
  text: string;
  at: string;
  own: boolean;
  /** Avisos automáticos: van centrados, sin globo. */
  system?: boolean;
  /** Tildes de leído. Sin valor no se muestran. */
  read?: boolean;
  /** Quién escribe, en los grupos. */
  sender?: { id: string; name: string; avatarUrl: string | null };
}

interface ChatViewProps {
  title: string;
  subtitle: string;
  avatarUrl: string | null;
  group?: boolean;
  lines: ChatLine[];
  loading: boolean;
  failed: boolean;
  onRetry: () => void;
  empty: string;
  placeholder: string;
  /** false si no se pudo enviar: el texto vuelve a la barra. */
  onSend: (text: string) => Promise<boolean>;
  /** Tocar el nombre de arriba. */
  onHeader?: () => void;
  /** Tocar la cara de quien escribe. */
  onSender?: (id: string) => void;
  /** Mantener apretado un mensaje. */
  onHold?: (line: ChatLine) => void;
  /** Reemplaza la barra para escribir. */
  footer?: React.ReactNode;
}

const day = (line: ChatLine) => toISODate(new Date(line.at));

/** Una conversación: encabezado, globos agrupados por día y barra para escribir. */
export function ChatView({ title, subtitle, avatarUrl, group = false, lines, loading, failed, onRetry, empty, placeholder, onSend, onHeader, onSender, onHold, footer }: ChatViewProps): React.JSX.Element {
  const { colors } = useTheme();
  const styles = useThemedStyles(createStyles);
  const { t } = useTranslation();
  const insets = useSafeAreaInsets();
  const navigation = useNavigation();
  const [draft, setDraft] = useState('');
  const [sending, setSending] = useState(false);
  const newestFirst = useMemo(() => [...lines].reverse(), [lines]);

  const send = async () => {
    const text = draft.trim();
    if (!text || sending) return;
    setSending(true);
    setDraft('');
    if (!(await onSend(text))) setDraft((typed) => typed || text);
    setSending(false);
  };

  const renderLine = ({ item, index }: { item: ChatLine; index: number }) => {
    const before = newestFirst[index + 1];
    const newDay = !before || day(before) !== day(item);
    const newSender = newDay || before.system || before.sender?.id !== item.sender?.id;
    return (
      <View>
        {newDay ? <AppText variant="body12" color={colors.text.tertiary} align="center" style={styles.day}>{dayLabel(day(item), t.ui)}</AppText> : null}
        {item.system ? (
          <AppText variant="body12" color={colors.text.tertiary} align="center" style={styles.system}>{item.text}</AppText>
        ) : (
          <View style={[styles.line, item.own ? styles.lineOwn : styles.lineOther]}>
            {item.sender ? (
              <View style={styles.avatar}>
                {newSender ? (
                  <Pressable accessibilityRole="button" accessibilityLabel={item.sender.name} disabled={!onSender} hitSlop={6} onPress={() => onSender?.(item.sender!.id)}>
                    <Avatar name={item.sender.name} imageUrl={item.sender.avatarUrl} size={28} />
                  </Pressable>
                ) : null}
              </View>
            ) : null}
            <View style={[styles.column, item.own ? styles.columnOwn : styles.columnOther]}>
              {item.sender && newSender ? <AppText variant="body12Medium" color={colors.text.secondary}>{item.sender.name}</AppText> : null}
              <Pressable accessibilityRole="text" disabled={!onHold} onLongPress={() => onHold?.(item)} style={({ pressed }) => [styles.bubble, item.own ? styles.bubbleOwn : styles.bubbleOther, pressed && styles.pressed]}>
                <AppText variant="body16" color={item.own ? colors.primary.onText : colors.text.primary}>{item.text}</AppText>
              </Pressable>
              <View style={styles.meta}>
                <AppText variant="caps11" color={colors.text.disabled}>{formatTime(item.at)}</AppText>
                {item.read === undefined ? null : (
                  <Ionicons name={item.read ? 'checkmark-done' : 'checkmark'} size={14} color={item.read ? colors.water : colors.text.disabled} />
                )}
              </View>
            </View>
          </View>
        )}
      </View>
    );
  };

  return (
    <KeyboardAvoidingView style={styles.flex} behavior="padding">
      <View style={[styles.header, { paddingTop: insets.top + spacing.xs }]}>
        <IconButton icon="chevron-back" onPress={() => navigation.goBack()} accessibilityLabel={t.ui.back} />
        <Pressable accessibilityRole={onHeader ? 'button' : 'none'} disabled={!onHeader} onPress={onHeader} style={({ pressed }) => [styles.headerMain, pressed && styles.pressed]}>
          <Avatar name={title} imageUrl={avatarUrl} size={36} shape={group ? 'rounded' : 'circle'} />
          <View style={styles.headerText}>
            <AppText variant="body16SemiBold" color={colors.text.primary} numberOfLines={1}>{title}</AppText>
            <AppText variant="body12" color={colors.text.tertiary}>{subtitle}</AppText>
          </View>
        </Pressable>
      </View>

      <View style={styles.flex}>
        {loading ? <View style={styles.padded}><CardSkeleton /><CardSkeleton /></View>
          : failed && lines.length === 0 ? <ErrorState message={t.messages.load_error} onRetry={onRetry} />
            : lines.length === 0 ? <EmptyState hideIllustration title={t.messages.empty_title} message={empty} />
              : (
                <FlatList
                  data={newestFirst}
                  keyExtractor={(line) => line.id}
                  renderItem={renderLine}
                  inverted
                  showsVerticalScrollIndicator={false}
                  keyboardShouldPersistTaps="handled"
                  keyboardDismissMode="interactive"
                  contentContainerStyle={styles.list}
                />
              )}
      </View>

      {footer ?? <Composer value={draft} onChangeText={setDraft} onSend={() => void send()} placeholder={placeholder} />}
    </KeyboardAvoidingView>
  );
}

const createStyles = (colors: Colors) => StyleSheet.create({
  flex: { flex: 1, backgroundColor: colors.background },
  padded: { paddingHorizontal: layout.screenPadding },
  header: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, paddingHorizontal: layout.screenPadding, paddingBottom: spacing.sm },
  headerMain: { flex: 1, minWidth: 0, flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  headerText: { flex: 1, minWidth: 0 },
  pressed: { opacity: 0.7 },
  list: { paddingHorizontal: layout.screenPadding, paddingVertical: spacing.sm },
  day: { marginVertical: spacing.md },
  system: { marginBottom: spacing.md, paddingHorizontal: spacing.xl },
  line: { flexDirection: 'row', gap: spacing.xs, marginBottom: spacing.sm, maxWidth: '86%' },
  lineOwn: { alignSelf: 'flex-end' },
  lineOther: { alignSelf: 'flex-start' },
  avatar: { width: 28 },
  column: { flexShrink: 1, minWidth: 0, gap: 3 },
  columnOwn: { alignItems: 'flex-end' },
  columnOther: { alignItems: 'flex-start' },
  bubble: { borderRadius: radius.lg, paddingHorizontal: spacing.md, paddingVertical: spacing.xs },
  bubbleOwn: { backgroundColor: colors.primary.default, borderBottomRightRadius: radius.sm },
  bubbleOther: { backgroundColor: colors.surface.elevated, borderBottomLeftRadius: radius.sm },
  meta: { flexDirection: 'row', alignItems: 'center', gap: spacing.xxs },
});
