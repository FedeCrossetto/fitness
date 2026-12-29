import React, { useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { useKeepAwake } from 'expo-keep-awake';
import Svg, { Circle } from 'react-native-svg';
import { goalMinutes } from '@reset-fitness/shared';
import { spacing, useTheme } from '../../theme';
import { hapticSuccess, hapticTap } from '../../lib/haptics';
import { playStepSound } from '../../lib/sounds';
import { formatRestCountdown } from '../../lib/trainingSession';
import { syncGoalAlert } from '../../services/restAlert';
import { useGoalsStore } from '../../stores/goalsStore';
import { useTranslation } from '../../stores/i18nStore';
import { useUiStore } from '../../stores/uiStore';
import type { DailyGoalRow } from '../../types/database';
import { AppText, BottomSheet, Button } from '../common';

const SIZE = 220;
const STROKE = 10;
const RADIUS = (SIZE - STROKE) / 2;
const LENGTH = 2 * Math.PI * RADIUS;
/** La hoja tiene que terminar de cerrarse antes de que aparezca el festejo de las metas del día. */
const CLOSING_MS = 450;

/** Lo que faltaba de cada meta al cerrar la hoja: al volver a abrirla sigue desde ahí. */
const paused = new Map<string, number>();

function KeepAwake(): null {
  useKeepAwake();
  return null;
}

/** Timer de una meta con minutos ("Meditar 5 min"). Al llegar a cero la marca como hecha. */
export function GoalTimerSheet({ goal, onClose }: { goal: DailyGoalRow | null; onClose: () => void }): React.JSX.Element {
  // Mientras la hoja se cierra se sigue viendo la última meta.
  const [last, setLast] = useState(goal);
  if (goal && goal !== last) setLast(goal);
  return (
    <BottomSheet visible={goal !== null} onClose={onClose} title={last?.text}>
      {last ? <Timer key={last.id} goal={last} open={goal !== null} onClose={onClose} /> : null}
    </BottomSheet>
  );
}

function Timer({ goal, open, onClose }: { goal: DailyGoalRow; open: boolean; onClose: () => void }): React.JSX.Element {
  const { colors } = useTheme();
  const { t } = useTranslation();
  const total = (goalMinutes(goal) ?? 0) * 60_000;
  const [left, setLeft] = useState(() => paused.get(goal.id) ?? total);
  /** Hora de fin mientras corre: así la cuenta es exacta aunque el teléfono se bloquee. */
  const [endsAt, setEndsAt] = useState<number | null>(null);
  const running = endsAt !== null;
  const started = running || left < total;

  const hold = (ms: number) => {
    setEndsAt(null);
    setLeft(ms);
    if (ms < total) paused.set(goal.id, ms);
    else paused.delete(goal.id);
  };
  const finish = () => {
    hold(total);
    hapticSuccess();
    onClose();
    setTimeout(() => {
      const { goals, toggleGoal } = useGoalsStore.getState();
      if (goals.some((item) => item.id === goal.id && !item.completed)) void toggleGoal(goal.id);
    }, CLOSING_MS);
  };
  const tick = () => {
    if (endsAt === null) return;
    const ms = endsAt - Date.now();
    if (!open) hold(Math.max(1000, ms));
    else if (ms > 0) setLeft(ms);
    else {
      void playStepSound('change');
      useUiStore.getState().showToast('success', t.goals.timer_done);
      finish();
    }
  };

  useEffect(() => {
    if (!running) return;
    const interval = setInterval(tick, 250);
    return () => clearInterval(interval);
  });
  useEffect(() => {
    syncGoalAlert(open ? endsAt : null);
    return () => syncGoalAlert(null);
  }, [open, endsAt]);

  const toggle = () => {
    hapticTap();
    if (endsAt === null) setEndsAt(Date.now() + left);
    else hold(Math.max(1000, endsAt - Date.now()));
  };

  return (
    <View style={styles.wrap}>
      {running && open ? <KeepAwake /> : null}
      <View style={styles.ring} accessibilityRole="timer">
        <Svg width={SIZE} height={SIZE} style={styles.svg}>
          <Circle cx={SIZE / 2} cy={SIZE / 2} r={RADIUS} stroke={colors.border.default} strokeWidth={STROKE} fill="none" />
          <Circle
            cx={SIZE / 2}
            cy={SIZE / 2}
            r={RADIUS}
            stroke={colors.primary.default}
            strokeWidth={STROKE}
            strokeLinecap="round"
            strokeDasharray={LENGTH}
            strokeDashoffset={LENGTH * (1 - left / total)}
            fill="none"
          />
        </Svg>
        <AppText variant="h1" color={colors.text.primary} style={styles.digits}>{formatRestCountdown(Math.ceil(left / 1000))}</AppText>
        {started && !running ? <AppText variant="body13" color={colors.text.tertiary}>{t.goals.timer_paused}</AppText> : null}
      </View>
      <View style={styles.row}>
        {started ? <Button label={t.goals.timer_stop} variant="secondary" onPress={() => hold(total)} style={styles.grow} /> : null}
        <Button label={running ? t.goals.timer_pause : started ? t.goals.timer_resume : t.goals.timer_start} onPress={toggle} style={styles.grow} />
      </View>
      <Button label={t.goals.timer_mark} variant="ghost" onPress={finish} fullWidth />
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { alignItems: 'center', gap: spacing.md },
  ring: { width: SIZE, height: SIZE, alignItems: 'center', justifyContent: 'center', marginVertical: spacing.sm },
  svg: { position: 'absolute', transform: [{ rotate: '-90deg' }] },
  digits: { fontSize: 52, lineHeight: 60, fontVariant: ['tabular-nums'] },
  row: { flexDirection: 'row', gap: spacing.sm, alignSelf: 'stretch' },
  grow: { flex: 1 },
});
