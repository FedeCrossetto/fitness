import React, { useEffect } from 'react';
import { ActivityIndicator, Alert, Linking, Pressable, StyleSheet, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { formatCardioDistance, formatCardioTime, formatPace, type CardioSport } from '@reset-fitness/shared';
import type { StravaActivityRow } from '@reset-fitness/shared/types/database';
import { AppText, Card, IconButton, ListRow } from '../common';
import { Colors, radius, spacing, useTheme, useThemedStyles } from '../../theme';
import { formatShortDate } from '../../lib/dates';
import { hapticSuccess } from '../../lib/haptics';
import { useTranslation } from '../../stores/i18nStore';
import { useStravaStore, type StravaError } from '../../stores/stravaStore';
import { useSyncStore } from '../../stores/syncStore';
import { useUiStore } from '../../stores/uiStore';

/** Naranja oficial de la guía de marca de Strava. */
const STRAVA_ORANGE = '#FC5200';

export function stravaSport(type: string): CardioSport {
  if (/run/i.test(type)) return 'run';
  if (/ride|velomobile|handcycle/i.test(type)) return 'bike';
  if (/swim/i.test(type)) return 'swim';
  if (/row/i.test(type)) return 'row';
  if (/walk|hike/i.test(type)) return 'walk';
  return 'other';
}

/** Abre Strava para conectar la cuenta y avisa cómo salió. */
export function useConnectStrava(): () => Promise<void> {
  const { t } = useTranslation();
  const connect = useStravaStore((s) => s.connect);
  return async () => {
    const error = await connect();
    if (error === 'cancelled') return;
    const messages: Record<StravaError, string> = {
      not_configured: t.strava.err_not_configured,
      missing_scope: t.strava.err_missing_scope,
      in_use: t.strava.err_in_use,
      generic: t.strava.err_generic,
    };
    if (!error) hapticSuccess();
    useUiStore.getState().showToast(error ? 'error' : 'success', error ? messages[error] : t.strava.connected_toast);
  };
}

/** Fila de "Sincronizar con": la primera vez conecta la cuenta ahí mismo. */
export function StravaSyncRow(): React.JSX.Element {
  const { t } = useTranslation();
  const { available, connected, canUpload, busy, load } = useStravaStore();
  const { strava, setStrava } = useSyncStore();
  const connect = useConnectStrava();
  useEffect(() => { void load(); }, [load]);

  const onChange = async (value: boolean): Promise<void> => {
    if (value && !(connected && canUpload)) await connect();
    const state = useStravaStore.getState();
    const allowed = state.connected && state.canUpload;
    if (value && state.connected && !allowed) useUiStore.getState().showToast('error', t.strava.err_upload_scope);
    setStrava(value && allowed);
  };
  return (
    <ListRow
      icon="bicycle-outline"
      label={t.strava.title}
      sub={!available ? t.strava.err_not_configured : connected && canUpload ? t.strava.upload_on : t.strava.upload_off}
      toggle={{ value: strava && connected && canUpload, disabled: !available || busy, onChange: (value) => void onChange(value) }}
    />
  );
}

/** Conexión con Strava, en Ajustes → Integraciones. */
export function StravaCard(): React.JSX.Element {
  const { colors } = useTheme();
  const { t } = useTranslation();
  const styles = useThemedStyles(createStyles);
  const { available, connected, busy, load, disconnect } = useStravaStore();

  useEffect(() => { void load(); }, [load]);

  const toast = useUiStore.getState().showToast;
  const onConnect = useConnectStrava();
  const onDisconnect = () => Alert.alert(t.strava.disconnect, t.strava.disconnect_confirm, [
    { text: t.ui.cancel, style: 'cancel' },
    {
      text: t.strava.disconnect,
      style: 'destructive',
      onPress: () => void disconnect().then((ok) => toast(ok ? 'success' : 'error', ok ? t.strava.disconnected_toast : t.strava.err_generic)),
    },
  ]);

  return (
    <Card style={styles.card}>
      <View style={styles.row}>
        <View style={styles.icon}><Ionicons name="bicycle-outline" size={18} color={STRAVA_ORANGE} /></View>
        <View style={styles.flex}>
          <AppText variant="body16Medium" color={colors.text.primary}>{t.strava.title}</AppText>
          <AppText variant="body12" color={colors.text.tertiary}>{connected ? t.strava.sub_on : available ? t.strava.sub_off : t.settings.strava_off}</AppText>
        </View>
        {connected ? (
          <Pressable accessibilityRole="button" onPress={onDisconnect} disabled={busy} hitSlop={10}>
            <AppText variant="body14Medium" color={colors.states.error}>{t.strava.disconnect}</AppText>
          </Pressable>
        ) : null}
      </View>
      {connected || !available ? null : (
        <Pressable accessibilityRole="button" onPress={() => void onConnect()} disabled={busy} style={({ pressed }) => [styles.connect, (pressed || busy) && { opacity: 0.8 }]}>
          {busy ? <ActivityIndicator color="#fff" /> : <AppText variant="body16SemiBold" color="#fff">{t.strava.connect}</AppText>}
        </Pressable>
      )}
    </Card>
  );
}

/** Datos de una actividad con el link y los créditos que exige Strava. */
export function StravaActivityInfo({ activity }: { activity: StravaActivityRow }): React.JSX.Element {
  const { colors } = useTheme();
  const styles = useThemedStyles(createStyles);
  const { distance_m: meters, moving_seconds: seconds } = activity;
  const isFoot = ['run', 'walk'].includes(stravaSport(activity.sport_type));
  const stats = [
    meters ? formatCardioDistance(meters) : null,
    seconds ? formatCardioTime(seconds) : null,
    isFoot && meters && seconds ? `${formatPace(seconds / (meters / 1000))} /km` : null,
    activity.average_hr ? `${Math.round(activity.average_hr)} ppm` : null,
  ].filter(Boolean).join(' · ');
  return (
    <View style={styles.flex}>
      <AppText variant="body14SemiBold" color={colors.text.primary} numberOfLines={1}>{activity.name}</AppText>
      <AppText variant="body12" color={colors.text.tertiary}>
        {[formatShortDate(activity.local_date), activity.device_name].filter(Boolean).join(' · ')}
      </AppText>
      {stats ? <AppText variant="body13Medium" color={colors.text.secondary}>{stats}</AppText> : null}
      <Pressable accessibilityRole="link" hitSlop={8} onPress={() => void Linking.openURL(`https://www.strava.com/activities/${activity.id}`)}>
        <AppText variant="body12SemiBold" color={STRAVA_ORANGE} style={styles.link}>View on Strava</AppText>
      </Pressable>
    </View>
  );
}

/** Actividades de los últimos 7 días, para registrarlas en el plan. */
export function StravaRecent({ onRegister }: { onRegister: (activity: StravaActivityRow) => void }): React.JSX.Element | null {
  const { colors } = useTheme();
  const { t } = useTranslation();
  const styles = useThemedStyles(createStyles);
  const { connected, activities, busy, sync } = useStravaStore();
  if (!connected) return null;
  return (
    <Card style={styles.card}>
      <View style={styles.row}>
        <View style={styles.flex}>
          <AppText variant="body16SemiBold" color={colors.text.primary}>{t.strava.recent}</AppText>
          <AppText variant="body12" color={colors.text.tertiary}>{t.strava.private_note}</AppText>
        </View>
        {busy
          ? <ActivityIndicator color={colors.text.tertiary} />
          : <IconButton icon="refresh" onPress={() => void sync()} accessibilityLabel={t.strava.refresh} />}
      </View>
      {activities.length === 0 ? (
        <AppText variant="body13" color={colors.text.tertiary}>{t.strava.empty}</AppText>
      ) : activities.slice(0, 5).map((a) => (
        <View key={a.id} style={[styles.row, styles.activity]}>
          <StravaActivityInfo activity={a} />
          <Pressable accessibilityRole="button" onPress={() => onRegister(a)} style={({ pressed }) => [styles.register, pressed && { opacity: 0.7 }]}>
            <AppText variant="body13SemiBold" color={colors.text.primary}>{t.strava.register}</AppText>
          </Pressable>
        </View>
      ))}
      <AppText variant="body12SemiBold" color={STRAVA_ORANGE}>Powered by Strava</AppText>
    </Card>
  );
}

const createStyles = (colors: Colors) => StyleSheet.create({
  card: { marginTop: spacing.xs, gap: spacing.sm },
  flex: { flex: 1 },
  row: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  icon: { width: 36, height: 36, borderRadius: 10, backgroundColor: colors.surface.elevated, alignItems: 'center', justifyContent: 'center' },
  connect: { minHeight: 48, borderRadius: radius.sm, backgroundColor: STRAVA_ORANGE, alignItems: 'center', justifyContent: 'center' },
  activity: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.border.subtle, paddingTop: spacing.sm },
  register: { borderRadius: radius.pill, borderWidth: 1, borderColor: colors.border.strong, paddingHorizontal: spacing.sm, paddingVertical: spacing.xs, maxWidth: 130 },
  link: { textDecorationLine: 'underline', marginTop: 2 },
});
