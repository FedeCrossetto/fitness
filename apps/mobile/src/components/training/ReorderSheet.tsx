import React, { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { Gesture, GestureDetector, GestureHandlerRootView, ScrollView } from 'react-native-gesture-handler';
import Animated, { useAnimatedStyle, useSharedValue, withTiming, type SharedValue } from 'react-native-reanimated';
import { scheduleOnRN } from 'react-native-worklets';
import { Ionicons } from '@expo/vector-icons';
import { moveExercise, type WorkoutSessionExercise } from '@reset-fitness/shared';
import { Colors, spacing, useTheme, useThemedStyles } from '../../theme';
import { hapticSelect } from '../../lib/haptics';
import { useTranslation } from '../../stores/i18nStore';
import { AppText, BottomSheet, Button } from '../common';
import { ExerciseIcon } from './ExerciseIcon';

const ROW = 64;

interface RowProps {
  item: WorkoutSessionExercise;
  index: number;
  count: number;
  /** Índice que se está arrastrando (-1 = ninguno) y a cuántos píxeles de su lugar está. */
  dragging: SharedValue<number>;
  offset: SharedValue<number>;
  onMove: (from: number, to: number) => void;
}

function Row({ item, index, count, dragging, offset, onMove }: RowProps): React.JSX.Element {
  const { colors } = useTheme();
  const styles = useThemedStyles(createStyles);

  const pan = Gesture.Pan()
    .activateAfterLongPress(120)
    .onStart(() => { dragging.value = index; offset.value = 0; scheduleOnRN(hapticSelect); })
    .onUpdate((event) => { offset.value = Math.max(-index * ROW, Math.min((count - 1 - index) * ROW, event.translationY)); })
    .onEnd(() => { scheduleOnRN(onMove, index, index + Math.round(offset.value / ROW)); })
    .onFinalize((_event, success) => { if (!success) dragging.value = -1; });

  const style = useAnimatedStyle(() => {
    const from = dragging.value;
    if (from === index) return { transform: [{ translateY: offset.value }], zIndex: 1, elevation: 4 };
    const to = from < 0 ? from : from + Math.round(offset.value / ROW);
    // Los del medio se corren un lugar para dejarle espacio.
    const shift = from < 0 ? 0 : index > from && index <= to ? -ROW : index < from && index >= to ? ROW : 0;
    return { transform: [{ translateY: from < 0 ? 0 : withTiming(shift, { duration: 140 }) }], zIndex: 0, elevation: 0 };
  });

  return (
    <Animated.View
      style={[styles.row, style]}
      accessible
      accessibilityLabel={item.exerciseName}
      accessibilityActions={[{ name: 'decrement' }, { name: 'increment' }]}
      onAccessibilityAction={({ nativeEvent }) => onMove(index, Math.max(0, Math.min(count - 1, index + (nativeEvent.actionName === 'increment' ? 1 : -1))))}
    >
      <ExerciseIcon size={40} shape="circle" imageUrl={item.imageUrl} bodyPart={item.bodyPart} targetMuscle={item.targetMuscles?.[0]} />
      <AppText variant="body16" color={colors.text.primary} numberOfLines={2} style={styles.name}>{item.exerciseName}</AppText>
      <GestureDetector gesture={pan}>
        <View style={styles.handle}><Ionicons name="reorder-three-outline" size={26} color={colors.text.tertiary} /></View>
      </GestureDetector>
    </Animated.View>
  );
}

/** Cambia el orden de los ejercicios arrastrándolos. */
export function ReorderSheet({ visible, exercises, onChange, onClose }: {
  visible: boolean;
  exercises: WorkoutSessionExercise[];
  onChange: (exercises: WorkoutSessionExercise[]) => void;
  onClose: () => void;
}): React.JSX.Element {
  const { t } = useTranslation();
  const [list, setList] = useState(exercises);
  const [shown, setShown] = useState(visible);
  const dragging = useSharedValue(-1);
  const offset = useSharedValue(0);
  if (shown !== visible) {
    setShown(visible);
    if (visible) setList(exercises);
  }

  const move = (from: number, to: number) => {
    dragging.value = -1;
    if (from !== to) setList((current) => moveExercise(current, from, to));
  };

  return (
    <BottomSheet visible={visible} onClose={onClose} title={t.routines.reorder} subtitle={t.routines.reorder_hint}>
      <GestureHandlerRootView style={sheetStyles.root}>
        <ScrollView style={sheetStyles.list}>
          {list.map((item, index) => (
            <Row key={item.workoutExerciseId} item={item} index={index} count={list.length} dragging={dragging} offset={offset} onMove={move} />
          ))}
        </ScrollView>
      </GestureHandlerRootView>
      <Button label={t.routines.done} fullWidth onPress={() => { onChange(list); onClose(); }} />
    </BottomSheet>
  );
}

const sheetStyles = StyleSheet.create({ root: { flexGrow: 0, marginBottom: spacing.md }, list: { maxHeight: 440 } });

const createStyles = (colors: Colors) => StyleSheet.create({
  row: { height: ROW, flexDirection: 'row', alignItems: 'center', gap: spacing.sm, backgroundColor: colors.surface.base },
  name: { flex: 1 },
  handle: { width: 48, height: ROW, alignItems: 'center', justifyContent: 'center' },
});
