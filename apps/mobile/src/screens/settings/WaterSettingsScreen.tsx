import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { i, recommendedWaterMl, stepWaterGoal, WATER_GOAL_MAX, WATER_GOAL_MIN } from '@reset-fitness/shared';
import { Colors, layout, radius, spacing, useTheme, useThemedStyles } from '../../theme';
import { AppText, ListLabel, ListRow } from '../../components/common';
import { hapticSelect } from '../../lib/haptics';
import { decimal } from '../../lib/number';
import { useWaterStatus } from '../../hooks/useWaterStatus';
import { openNotificationSettings, requestNotificationPermissions } from '../../services/notifications';
import { useAuthStore } from '../../stores/authStore';
import { useGoalsStore, waterGoalMl } from '../../stores/goalsStore';
import { useTranslation } from '../../stores/i18nStore';
import { useProgressStore } from '../../stores/progressStore';
import { useSocialStore } from '../../stores/socialStore';
import { useWaterPrefs } from '../../stores/waterPrefsStore';
import { SettingsPage } from './SettingsPage';

const SAVE_AFTER = 700;
const HALF_HOUR = 30;
/** Entre el primer aviso y el cierre tiene que haber lugar para repartir. */
const MIN_WINDOW = 4 * 60;
const LAST_MINUTE = 23 * 60 + 30;

const clock = (minutes: number): string => `${String(Math.floor(minutes / 60)).padStart(2, '0')}:${String(minutes % 60).padStart(2, '0')}`;

interface StepperProps {
  label: string;
  value: string;
  onStep: (direction: 1 | -1) => void;
  min: boolean;
  max: boolean;
  large?: boolean;
}

function Stepper({ label, value, onStep, min, max, large = false }: StepperProps): React.JSX.Element {
  const { colors } = useTheme();
  const { t } = useTranslation();
  const styles = useThemedStyles(createStyles);
  const button = (direction: 1 | -1, disabled: boolean) => (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${label}: ${direction > 0 ? t.hydration.more : t.hydration.less}`}
      disabled={disabled}
      hitSlop={6}
      onPress={() => { hapticSelect(); onStep(direction); }}
      style={({ pressed }) => [styles.step, large && styles.stepLarge, (pressed || disabled) && styles.dim]}
    >
      <Ionicons name={direction > 0 ? 'add' : 'remove'} size={large ? 24 : 18} color={colors.text.primary} />
    </Pressable>
  );
  return (
    <View style={large ? styles.goal : styles.row}>
      {large ? null : <AppText variant="body16" color={colors.text.primary} style={styles.flex}>{label}</AppText>}
      {button(-1, min)}
      <AppText variant={large ? 'h1' : 'body16SemiBold'} color={large ? colors.water : colors.text.primary} align="center" accessibilityLiveRegion="polite" style={large ? styles.flex : styles.time}>{value}</AppText>
      {button(1, max)}
    </View>
  );
}

/** Cuánta agua por día, y los avisos que se calculan desde la última carga. */
export function WaterSettingsScreen(): React.JSX.Element {
  const { colors } = useTheme();
  const { t } = useTranslation();
  const h = t.hydration;
  const styles = useThemedStyles(createStyles);
  const userId = useAuthStore((s) => s.session?.user.id);
  const saved = useGoalsStore(waterGoalMl);
  const setWaterGoal = useGoalsStore((s) => s.setWaterGoal);
  const sex = useSocialStore((s) => s.me?.sex);
  const measured = useProgressStore((s) => s.measurements.find((row) => row.gender)?.gender);
  const { enabled, from, to, set } = useWaterPrefs();
  const { text: next, blocked, refresh } = useWaterStatus();
  const recommended = recommendedWaterMl(sex === 'male' || sex === 'female' ? sex : measured);

  // Se guarda al dejar de tocar, y también si se sale antes.
  const [draft, setDraft] = useState<number | null>(null);
  const pending = useRef<number | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const goal = draft ?? saved;
  const save = useCallback(() => {
    if (timer.current) clearTimeout(timer.current);
    const goalMl = pending.current;
    pending.current = null;
    if (!userId || goalMl === null) return;
    void setWaterGoal(userId, goalMl).then(() => { if (pending.current === null) setDraft(null); });
  }, [userId, setWaterGoal]);
  const change = (goalMl: number) => {
    setDraft(goalMl);
    pending.current = goalMl;
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(save, SAVE_AFTER);
  };
  useEffect(() => save, [save]);

  const onToggle = async (value: boolean) => {
    if (!value) { set({ enabled: false }); return; }
    const status = await requestNotificationPermissions().catch(() => 'denied');
    if (status === 'granted') set({ enabled: true });
    refresh();
  };

  return (
    <SettingsPage title={h.settings_title}>
      <ListLabel>{h.daily_goal}</ListLabel>
      <Stepper large label={h.daily_goal} value={`${decimal(goal / 1000, 2)} L`} min={goal <= WATER_GOAL_MIN} max={goal >= WATER_GOAL_MAX} onStep={(direction) => change(stepWaterGoal(goal, direction))} />
      <ListRow label={i(h.recommended, { l: decimal(recommended / 1000, 2) })} sub={h.recommended_sub} checked={goal === recommended} onPress={() => change(recommended)} />

      <ListLabel>{h.reminder}</ListLabel>
      {blocked ? <ListRow icon="notifications-off-outline" danger label={t.settings.push_off} sub={t.social.open_settings} onPress={openNotificationSettings} /> : null}
      <ListRow label={h.reminder_on} sub={next ?? h.reminder_sub} toggle={{ value: enabled && !blocked, onChange: (value) => void onToggle(value) }} />
      {enabled && !blocked ? (
        <>
          <Stepper label={h.from} value={clock(from)} min={from <= 0} max={from >= to - MIN_WINDOW} onStep={(direction) => set({ from: from + direction * HALF_HOUR })} />
          <Stepper label={h.to} value={clock(to)} min={to <= from + MIN_WINDOW} max={to >= LAST_MINUTE} onStep={(direction) => set({ to: to + direction * HALF_HOUR })} />
          <AppText variant="body13" color={colors.text.tertiary} style={styles.note}>{h.how}</AppText>
        </>
      ) : null}
      <AppText variant="body13" color={colors.text.tertiary} style={styles.note}>{h.medical}</AppText>
    </SettingsPage>
  );
}

const createStyles = (colors: Colors) => StyleSheet.create({
  flex: { flex: 1 },
  goal: { flexDirection: 'row', alignItems: 'center', paddingVertical: spacing.lg },
  row: { flexDirection: 'row', alignItems: 'center', gap: spacing.xs, minHeight: layout.minHitTarget + 12, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: colors.border.default },
  step: { width: 36, height: 36, borderRadius: radius.pill, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.surface.elevated },
  stepLarge: { width: 52, height: 52 },
  dim: { opacity: 0.4 },
  time: { width: 60 },
  note: { marginTop: spacing.md },
});
