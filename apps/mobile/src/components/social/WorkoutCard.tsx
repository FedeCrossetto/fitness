import React, { memo, useEffect, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { Image } from 'expo-image';
import { Ionicons } from '@expo/vector-icons';
import {
  averagePace, countRecords, formatLogDistance, formatWorkoutDuration,
  type FeedWorkout,
} from '@reset-fitness/shared';
import { layout, radius, spacing, Colors, useTheme, useThemedStyles } from '../../theme';
import { AppText, Avatar } from '../common';
import { ExerciseIcon } from '../training/ExerciseIcon';
import { LikeButton } from './LikeButton';
import { hapticSelect } from '../../lib/haptics';
import { shareText } from '../../lib/share';
import { timeAgo } from '../../lib/ago';
import { workoutPhotoUrl } from '../../services/social';
import { useSocialNavigation } from '../../hooks/useSocialNavigation';
import { useTranslation } from '../../stores/i18nStore';
import { kilos, setCount } from '../../lib/number';

const TROPHY = '#F5B301';
const PREVIEW = 3;

export function WorkoutPhoto({ path, style }: { path: string; style: object }): React.JSX.Element {
  const [url, setUrl] = useState<string | null>(null);
  useEffect(() => {
    let live = true;
    void workoutPhotoUrl(path).then((value) => { if (live) setUrl(value); });
    return () => { live = false; };
  }, [path]);
  return <Image source={url ? { uri: url, cacheKey: path } : undefined} style={style} contentFit="cover" transition={150} />;
}

export function WorkoutStats({ item }: { item: FeedWorkout }): React.JSX.Element {
  const { colors } = useTheme();
  const { t, language } = useTranslation();
  const records = countRecords(item.exercises);
  const cardio = item.type === 'cardio';
  const pace = cardio ? averagePace(item.seconds, item.distance, item.distance_unit, item.activity, language) : null;
  const stats = [
    { label: t.social.time, value: formatWorkoutDuration(item.seconds) },
    cardio
      ? item.distance ? { label: t.social.distance, value: formatLogDistance(item.distance, item.distance_unit, language) } : null
      : item.volume_kg ? { label: t.social.volume, value: kilos(item.volume_kg) } : null,
    pace ? { label: t.cardio.pace, value: pace } : null,
    records > 0 ? { label: t.social.records, value: String(records), trophy: true } : null,
  ];
  return (
    <View style={styles.stats}>
      {stats.map((stat) => stat && (
        <View key={stat.label}>
          <AppText variant="body12" color={colors.text.tertiary}>{stat.label}</AppText>
          <View style={styles.statValue}>
            {'trophy' in stat ? <Ionicons name="trophy" size={14} color={TROPHY} /> : null}
            <AppText variant="body16Medium" color={colors.text.primary}>{stat.value}</AppText>
          </View>
        </View>
      ))}
    </View>
  );
}

/** "Le gustó a Ana, Beto y 3 más". El propio ya se ve en el pulgar. */
function likedByText(item: FeedWorkout, t: ReturnType<typeof useTranslation>['t']['social'], i18n: ReturnType<typeof useTranslation>['i18n']): string | null {
  const names = item.liked_by.map((person) => person.name ?? '').filter(Boolean).slice(0, 2);
  if (names.length === 0) return null;
  const rest = item.likes - (item.liked ? 1 : 0) - names.length;
  const text = rest > 0 ? `${names.join(', ')} ${i18n(t.and_more, { n: rest })}` : names.join(` ${t.and} `);
  return i18n(t.liked_by, { names: text });
}

export function WorkoutActions({ item, onLike, onComment }: { item: FeedWorkout; onLike: (item: FeedWorkout) => void; onComment: () => void }): React.JSX.Element {
  const { colors } = useTheme();
  const { t, i18n } = useTranslation();
  const share = () => shareText([
    `💪 ${item.title}`,
    formatWorkoutDuration(item.seconds),
    item.volume_kg ? kilos(item.volume_kg) : null,
  ].filter(Boolean).join(' · ') + ' — Reset');
  const action = (icon: keyof typeof Ionicons.glyphMap, label: string, onPress: () => void, count = 0) => (
    <Pressable accessibilityRole="button" accessibilityLabel={label} hitSlop={6} onPress={() => { hapticSelect(); onPress(); }} style={({ pressed }) => [styles.action, pressed && styles.pressed]}>
      <Ionicons name={icon} size={22} color={colors.text.primary} />
      {count > 0 ? <AppText variant="body13Medium" color={colors.text.secondary}>{count}</AppText> : null}
    </Pressable>
  );
  const liked = likedByText(item, t.social, i18n);
  return (
    <View>
      <View style={styles.actions}>
        <LikeButton liked={item.liked} count={item.likes} onPress={() => onLike(item)} />
        {action('chatbubble-outline', t.social.comment, onComment, item.comments)}
        {action('share-outline', t.social.share, share)}
      </View>
      {liked ? <AppText variant="body12" color={colors.text.tertiary} numberOfLines={1} style={styles.liked}>{liked}</AppText> : null}
    </View>
  );
}

export function WorkoutAuthor({ item }: { item: FeedWorkout }): React.JSX.Element {
  const { colors } = useTheme();
  const { t } = useTranslation();
  const navigation = useSocialNavigation();
  return (
    <Pressable
      accessibilityRole="button"
      disabled={item.mine}
      onPress={() => navigation.push('UserProfile', { userId: item.user.id })}
      style={({ pressed }) => [styles.author, pressed && styles.pressed]}
    >
      <Avatar name={item.user.name} imageUrl={item.user.avatar_url} size={40} />
      <View style={styles.flex}>
        <AppText variant="body14SemiBold" color={colors.text.primary} numberOfLines={1}>{item.user.name || item.user.username}</AppText>
        <View style={styles.statValue}>
          <AppText variant="body12" color={colors.text.tertiary}>{timeAgo(item.at, t.social)}</AppText>
          {item.mine && item.visibility !== 'public' ? (
            <>
              <Ionicons name={item.visibility === 'team' ? 'people' : 'lock-closed'} size={item.visibility === 'team' ? 13 : 11} color={colors.text.tertiary} />
              <AppText variant="body12" color={colors.text.tertiary}>{item.visibility === 'private' ? t.social.only_you : item.visibility === 'team' ? t.social.you_and_team : t.social.you_and_coach}</AppText>
            </>
          ) : null}
        </View>
      </View>
    </Pressable>
  );
}

/** Un entrenamiento en el muro: números, primeros ejercicios y me gusta/comentar/compartir. */
export const WorkoutCard = memo(function WorkoutCard({ item, onLike }: { item: FeedWorkout; onLike: (item: FeedWorkout) => void }): React.JSX.Element {
  const { colors } = useTheme();
  const themed = useThemedStyles(createStyles);
  const { t, i18n } = useTranslation();
  const navigation = useSocialNavigation();
  const open = () => navigation.push('SharedWorkout', { logId: item.id });
  const more = item.exercises.length - PREVIEW;

  return (
    <View style={themed.card}>
      <WorkoutAuthor item={item} />
      <Pressable accessibilityRole="button" accessibilityLabel={item.title} onPress={open} style={({ pressed }) => [styles.body, pressed && styles.pressed]}>
        <AppText variant="body17SemiBold" color={colors.text.primary}>{item.title}</AppText>
        <WorkoutStats item={item} />
        {item.photo ? <WorkoutPhoto path={item.photo} style={themed.photo} /> : null}
        {item.exercises.length > 0 ? (
          <View style={themed.exercises}>
            {item.exercises.slice(0, PREVIEW).map((exercise, index) => (
              <View key={`${exercise.exerciseId}-${index}`} style={styles.exercise}>
                <ExerciseIcon size={44} shape="circle" imageUrl={exercise.imageUrl} bodyPart={exercise.bodyPart} targetMuscle={exercise.targetMuscles?.[0]} />
                <AppText variant="body14" color={colors.text.primary} numberOfLines={2} style={styles.flex}>
                  {setCount(exercise.sets.length)} · {exercise.exerciseName}
                </AppText>
              </View>
            ))}
            {more > 0 ? (
              <AppText variant="body13" color={colors.text.tertiary} align="center">
                {more === 1 ? t.social.see_more_one : i18n(t.social.see_more, { n: more })}
              </AppText>
            ) : null}
          </View>
        ) : null}
      </Pressable>
      <WorkoutActions item={item} onLike={onLike} onComment={() => navigation.push('SharedWorkout', { logId: item.id, comment: true })} />
    </View>
  );
});

const styles = StyleSheet.create({
  flex: { flex: 1, minWidth: 0 },
  pressed: { opacity: 0.7 },
  author: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  body: { gap: spacing.sm, marginTop: spacing.sm },
  stats: { flexDirection: 'row', gap: spacing.xl },
  statValue: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  exercise: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  actions: { flexDirection: 'row', gap: spacing.lg, marginTop: spacing.xs },
  action: { flexDirection: 'row', alignItems: 'center', gap: 6, minHeight: layout.minHitTarget, minWidth: 32 },
  liked: { marginBottom: spacing.xxs },
});

const createStyles = (colors: Colors) => StyleSheet.create({
  card: { paddingHorizontal: layout.screenPadding, paddingTop: spacing.md, paddingBottom: spacing.xs, borderBottomWidth: 8, borderBottomColor: colors.surface.base },
  photo: { width: '100%', aspectRatio: 4 / 3, borderRadius: radius.md, backgroundColor: colors.surface.elevated },
  exercises: { gap: spacing.sm, paddingTop: spacing.sm, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.border.default },
});
