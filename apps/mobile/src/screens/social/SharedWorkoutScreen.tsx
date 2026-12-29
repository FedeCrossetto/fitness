import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Alert, KeyboardAvoidingView, Pressable, ScrollView, StyleSheet, TextInput, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useFocusEffect } from '@react-navigation/native';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { collectWorkedZones, sessionRecords, setBadges, type FeedWorkout, type SocialComment, type WorkoutSessionExercise } from '@reset-fitness/shared';
import { Colors, layout, radius, spacing, useTheme, useThemedStyles } from '../../theme';
import { AppText, Avatar, CardSkeleton, Composer, EmptyState, ErrorState, ListRow, ScreenHeader, SegmentedTabs } from '../../components/common';
import { WorkoutActions, WorkoutAuthor, WorkoutPhoto, WorkoutStats } from '../../components/social/WorkoutCard';
import { ExerciseDetail } from '../../components/training/ExerciseDetail';
import { ExerciseIcon } from '../../components/training/ExerciseIcon';
import { formatKg } from '../../components/training/ExerciseProgress';
import { SaveRoutineRow } from '../../components/training/SaveRoutineRow';
import { WorkedBodyMap } from '../../components/training/WorkedBodyMap';
import { timeAgo } from '../../lib/ago';
import { addComment, deleteComment, fetchComments, fetchSharedWorkout, setLiked } from '../../services/social';
import { useHasCoach } from '../../stores/accessStore';
import { useTranslation } from '../../stores/i18nStore';
import { useBodySex } from '../../hooks/useBodySex';
import { useUiStore } from '../../stores/uiStore';
import type { SocialStackParamList } from '../../types/navigation';

type Props = NativeStackScreenProps<SocialStackParamList, 'SharedWorkout'>;

function ExerciseSets({ exercise, onOpen }: { exercise: WorkoutSessionExercise; onOpen: () => void }): React.JSX.Element {
  const { colors } = useTheme();
  const { language } = useTranslation();
  const styles = useThemedStyles(createStyles);
  const records = useMemo(() => sessionRecords(exercise), [exercise]);
  const badges = setBadges(exercise.sets, language);
  return (
    <View style={styles.exercise}>
      <Pressable accessibilityRole="button" accessibilityLabel={exercise.exerciseName} onPress={onOpen} style={({ pressed }) => [styles.exerciseHead, pressed && styles.pressed]}>
        <ExerciseIcon size={44} shape="circle" imageUrl={exercise.imageUrl} bodyPart={exercise.bodyPart} targetMuscle={exercise.targetMuscles?.[0]} />
        <AppText variant="body16Medium" color={colors.text.primary} style={styles.grow}>{exercise.exerciseName}</AppText>
      </Pressable>
      {exercise.sets.map((set, i) => {
        if (!set.completed) return null;
        return (
          <View key={set.id} style={styles.set}>
            <AppText variant="body14SemiBold" color={set.type === 'warmup' ? '#F5B301' : colors.text.tertiary} style={styles.setNumber}>{badges[i]}</AppText>
            <AppText variant="body14" color={colors.text.primary}>
              {set.weightKg ? `${formatKg(set.weightKg)} × ${set.reps ?? 0}` : `${set.reps ?? 0} reps`}
            </AppText>
            {records.has(set.id) ? <Ionicons name="trophy" size={14} color="#F5B301" /> : null}
          </View>
        );
      })}
    </View>
  );
}

/** Un entrenamiento completo con sus músculos, series y comentarios. */
export function SharedWorkoutScreen({ navigation, route }: Props): React.JSX.Element {
  const { logId, comment: writing = false } = route.params;
  const { colors } = useTheme();
  const styles = useThemedStyles(createStyles);
  const { t } = useTranslation();
  const hasCoach = useHasCoach();
  const mySex = useBodySex();
  const [item, setItem] = useState<FeedWorkout | null | undefined>(undefined);
  const [comments, setComments] = useState<SocialComment[]>([]);
  const [failed, setFailed] = useState(false);
  const [audience, setAudience] = useState<SocialComment['audience']>('social');
  const [text, setText] = useState('');
  const [sending, setSending] = useState(false);
  const [touching, setTouching] = useState(false);
  const [opened, setOpened] = useState<WorkoutSessionExercise | null>(null);
  const input = useRef<TextInput>(null);
  const scroller = useRef<ScrollView>(null);
  /** Al comentar se queda en el último comentario mientras aparece el teclado, hasta que se toca la pantalla. */
  const atEnd = useRef(writing);
  const follow = () => { if (atEnd.current) scroller.current?.scrollToEnd({ animated: false }); };
  const write = () => {
    atEnd.current = true;
    scroller.current?.scrollToEnd({ animated: true });
    input.current?.focus();
  };

  const load = useCallback(async () => {
    try {
      const [workout, list] = await Promise.all([fetchSharedWorkout(logId), fetchComments(logId).catch(() => [])]);
      setItem(workout);
      setComments(list);
      setFailed(false);
    } catch {
      setFailed(true);
    }
  }, [logId]);
  useFocusEffect(useCallback(() => { void load(); }, [load]));

  const loaded = !!item;
  useEffect(() => {
    if (!loaded || !writing) return;
    // Mientras la pantalla está entrando, el teléfono descarta el foco.
    const timer = setTimeout(() => input.current?.focus(), 400);
    return () => clearTimeout(timer);
  }, [loaded, writing]);

  const fail = () => useUiStore.getState().showToast('error', t.social.action_error);
  const like = (workout: FeedWorkout) => {
    const apply = (liked: boolean) => setItem((prev) => (prev && prev.liked !== liked ? { ...prev, liked, likes: prev.likes + (liked ? 1 : -1) } : prev));
    apply(!workout.liked);
    void setLiked(workout.id, !workout.liked).catch(() => { apply(workout.liked); fail(); });
  };
  const send = async () => {
    const body = text.trim();
    if (!body || sending || !item) return;
    setSending(true);
    try {
      await addComment(item.id, body, item.mine ? audience : 'social');
      setText('');
      await load();
    } catch {
      fail();
    } finally {
      setSending(false);
    }
  };
  const remove = (comment: SocialComment) => Alert.alert(t.social.comment_delete_q, undefined, [
    { text: t.ui.cancel, style: 'cancel' },
    { text: t.social.delete, style: 'destructive', onPress: () => void deleteComment(comment.id).then(load).catch(fail) },
  ]);

  if (!item) {
    return (
      <View style={styles.flex}>
        <ScreenHeader title={t.social.workout} />
        {failed ? <ErrorState message={t.social.load_error} onRetry={() => void load()} />
          : item === null ? <EmptyState hideIllustration title={t.social.workout} message={t.social.workout_gone} />
            : <View style={styles.content}><CardSkeleton /><CardSkeleton /></View>}
      </View>
    );
  }

  const detail = { workoutId: '', exercises: item.exercises };
  const shown = comments.filter((comment) => !item.mine || comment.audience === audience);
  return (
    <KeyboardAvoidingView style={styles.flex} behavior="padding">
      <ScreenHeader title={t.social.workout} />
      <ScrollView ref={scroller} onContentSizeChange={follow} onLayout={follow} onScrollBeginDrag={() => { atEnd.current = false; }} style={styles.grow} scrollEnabled={!touching} keyboardShouldPersistTaps="handled" keyboardDismissMode="on-drag" showsVerticalScrollIndicator={false} contentContainerStyle={styles.content}>
        <WorkoutAuthor item={item} />
        <AppText variant="h2" color={colors.text.primary}>{item.title}</AppText>
        {item.note ? (
          <View>
            <AppText variant="body14" color={colors.text.secondary}>{item.note}</AppText>
            <AppText variant="body12" color={colors.text.tertiary}>{item.visibility === 'private' ? t.social.private_note : t.social.coach_note}</AppText>
          </View>
        ) : null}
        <WorkoutStats item={item} />
        {item.photo ? <WorkoutPhoto path={item.photo} style={styles.photo} /> : null}
        <View style={styles.actions}><WorkoutActions item={item} onLike={like} onComment={write} /></View>
        {collectWorkedZones(detail).length > 0 ? (
          <WorkedBodyMap sessionDetail={detail} gender={item.mine ? mySex : 'male'} variant="plain" onTouch={setTouching} />
        ) : null}
        {item.exercises.map((exercise, index) => <ExerciseSets key={`${exercise.exerciseId}-${index}`} exercise={exercise} onOpen={() => setOpened(exercise)} />)}
        <SaveRoutineRow title={item.title} exercises={item.exercises} mine={item.mine} onSave={(draft) => navigation.push('RoutineEditor', { draft })} />
        {item.mine ? <ListRow icon="create-outline" label={t.social.edit_workout} onPress={() => navigation.push('SessionSummary', { logId: item.id, edit: true })} /> : null}

        <AppText variant="body17SemiBold" color={colors.text.primary} style={styles.gap}>{t.social.comments}</AppText>
        {item.mine ? (
          <>
            {hasCoach ? <SegmentedTabs tabs={[t.social.comments_social, t.social.comments_coach]} activeIndex={audience === 'social' ? 0 : 1} onChange={(index) => setAudience(index === 0 ? 'social' : 'coach')} /> : null}
            {audience === 'coach' || item.visibility !== 'public' ? (
              <AppText variant="body12" color={colors.text.tertiary}>{item.visibility === 'private' ? t.social.private_note : audience === 'coach' ? t.social.coach_note : t.social.coach_only_note}</AppText>
            ) : null}
          </>
        ) : null}
        {shown.length === 0 ? <AppText variant="body14" color={colors.text.tertiary}>{t.social.comment_empty}</AppText> : null}
        {shown.map((comment) => (
          <Pressable key={comment.id} accessibilityRole="text" onLongPress={comment.can_delete ? () => remove(comment) : undefined} style={styles.comment}>
            <Avatar name={comment.user.name || comment.user.username} imageUrl={comment.user.avatar_url} size={36} />
            <View style={styles.grow}>
              <AppText variant="body12" color={colors.text.tertiary}>
                <AppText variant="body13SemiBold" color={colors.text.primary}>{comment.user.name || comment.user.username}</AppText>  {timeAgo(comment.at, t.social)}
              </AppText>
              <AppText variant="body14" color={colors.text.primary}>{comment.body}</AppText>
            </View>
            {comment.can_delete ? (
              <Pressable accessibilityRole="button" accessibilityLabel={t.social.delete} hitSlop={12} onPress={() => remove(comment)}>
                <Ionicons name="trash-outline" size={16} color={colors.text.tertiary} />
              </Pressable>
            ) : null}
          </Pressable>
        ))}
      </ScrollView>
      <Composer inputRef={input} value={text} onChangeText={setText} onSend={() => void send()} placeholder={t.social.comment_ph} maxLength={1000} />
      <ExerciseDetail
        visible={opened !== null}
        onClose={() => setOpened(null)}
        exerciseId={opened?.exerciseId ?? null}
        initialTab="how"
        fallback={opened ? { name: opened.exerciseName, image_url: opened.imageUrl ?? null } : undefined}
      />
    </KeyboardAvoidingView>
  );
}

const createStyles = (colors: Colors) => StyleSheet.create({
  flex: { flex: 1, backgroundColor: colors.background },
  grow: { flex: 1, minWidth: 0 },
  content: { paddingHorizontal: layout.screenPadding, paddingBottom: spacing.xl, gap: spacing.sm },
  gap: { marginTop: spacing.md },
  photo: { width: '100%', aspectRatio: 4 / 3, borderRadius: radius.md, backgroundColor: colors.surface.elevated },
  actions: { borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: colors.border.default },
  exercise: { gap: spacing.xs, paddingVertical: spacing.sm, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: colors.border.default },
  pressed: { opacity: 0.6 },
  exerciseHead: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  set: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, minHeight: 28 },
  setNumber: { width: 44, textAlign: 'center' },
  comment: { flexDirection: 'row', gap: spacing.sm, paddingVertical: spacing.xs },
});
