import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Dimensions, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { Image } from 'expo-image';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { i } from '@reset-fitness/shared';
import { layout, radius, spacing, Colors, useThemedStyles, useTheme } from '../../theme';
import { formatDayMonth } from '../../lib/dates';
import {
  AppText,
  BottomSheet,
  EmptyState,
  ScreenHeader,
  SegmentedTabs,
  Skeleton,
} from '../../components/common';
import { useAuthStore } from '../../stores/authStore';
import { useProgressStore } from '../../stores/progressStore';
import { useTranslation } from '../../stores/i18nStore';
import { useSignedUrls } from '../../hooks/useSignedUrls';
import type { ProgressPhotoRow } from '../../types/database';
import { useTabBarScrollPadding } from '../../hooks/useTabBarScrollPadding';
import type { ProgressStackParamList } from '../../types/navigation';
import { PHOTO_POSITIONS as POSITIONS } from './ProgressPhotosScreen';

type Props = NativeStackScreenProps<ProgressStackParamList, 'ProgressPhotoCompare'>;

const PANE_WIDTH = (Dimensions.get('window').width - layout.screenPadding * 2 - 1) / 2;

function sortPhotosAsc(rows: ProgressPhotoRow[]): ProgressPhotoRow[] {
  return [...rows].sort((a, b) => (a.recorded_at < b.recorded_at ? -1 : a.recorded_at > b.recorded_at ? 1 : 0));
}

function daysBetween(a: string, b: string): number {
  const ms = Math.abs(new Date(`${b}T12:00:00`).getTime() - new Date(`${a}T12:00:00`).getTime());
  return Math.max(0, Math.round(ms / (24 * 3600 * 1000)));
}

interface ComparePaneProps {
  label: string;
  weekLabel: string;
  photo: ProgressPhotoRow | null;
  url?: string;
  onPress: () => void;
  side: 'left' | 'right';
}

function ComparePane({ label, weekLabel, photo, url, onPress, side }: ComparePaneProps): React.JSX.Element {
  const { colors } = useTheme();
  const styles = useThemedStyles(createPaneStyles);

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={onPress}
      style={[styles.pane, side === 'left' ? styles.paneLeft : styles.paneRight]}
    >
      <View style={styles.paneHeader}>
        <AppText variant="caps11" color={colors.primary.text}>
          {label}
        </AppText>
        {photo ? (
          <>
            <AppText variant="body13SemiBold" color={colors.text.primary} numberOfLines={1}>
              {i(weekLabel, { n: photo.week_number })}
            </AppText>
            <AppText variant="body12" color={colors.text.tertiary} numberOfLines={1}>
              {formatDayMonth(photo.recorded_at)}
            </AppText>
          </>
        ) : null}
        <Ionicons name="chevron-down" size={14} color={colors.text.tertiary} style={styles.paneChevron} />
      </View>
      <View style={styles.imageWrap}>
        {url ? (
          <Image source={{ uri: url }} style={styles.image} contentFit="cover" transition={150} />
        ) : (
          <Skeleton width={PANE_WIDTH - spacing.sm * 2} height={340} borderRadius={radius.md} />
        )}
      </View>
    </Pressable>
  );
}

export function ProgressPhotoCompareScreen({ navigation, route }: Props): React.JSX.Element {
  const { colors } = useTheme();
  const styles = useThemedStyles(createStyles);
  const { t } = useTranslation();
  const scrollBottom = useTabBarScrollPadding();

  const initialPosition = route.params?.position ?? 'frente';
  const initialIndex = Math.max(0, POSITIONS.indexOf(initialPosition));

  const session = useAuthStore((s) => s.session);
  const userId = session?.user.id;

  const photos = useProgressStore((s) => s.photos);
  const loadPhotos = useProgressStore((s) => s.loadPhotos);

  const [activeIndex, setActiveIndex] = useState(initialIndex);
  const [leftId, setLeftId] = useState<string | null>(null);
  const [rightId, setRightId] = useState<string | null>(null);
  const [pickerSide, setPickerSide] = useState<'left' | 'right' | null>(null);

  const activePosition = POSITIONS[activeIndex]!;
  const labels = POSITIONS.map((position) => t.progress.photo_positions[position]);
  const urls = useSignedUrls('progress-photos', photos.map((photo) => photo.photo_url));

  useEffect(() => {
    if (userId) void loadPhotos(userId);
  }, [userId, loadPhotos]);

  const positionPhotos = useMemo(
    () => sortPhotosAsc(photos.filter((p) => p.position === activePosition)),
    [photos, activePosition],
  );

  useEffect(() => {
    if (positionPhotos.length === 0) {
      setLeftId(null);
      setRightId(null);
      return;
    }
    if (positionPhotos.length === 1) {
      setLeftId(positionPhotos[0]!.id);
      setRightId(positionPhotos[0]!.id);
      return;
    }
    setLeftId(positionPhotos[0]!.id);
    setRightId(positionPhotos[positionPhotos.length - 1]!.id);
  }, [activePosition, positionPhotos]);

  const leftPhoto = positionPhotos.find((p) => p.id === leftId) ?? null;
  const rightPhoto = positionPhotos.find((p) => p.id === rightId) ?? null;

  const spanLabel = useMemo(() => {
    if (!leftPhoto || !rightPhoto || leftPhoto.id === rightPhoto.id) return null;
    const days = daysBetween(leftPhoto.recorded_at, rightPhoto.recorded_at);
    if (days === 0) return t.progress.photos_compare_same_day;
    if (days < 14) return i(t.progress.photos_compare_days_apart, { n: days });
    const weeks = Math.max(1, Math.round(days / 7));
    return i(t.progress.photos_compare_weeks_apart, { n: weeks });
  }, [leftPhoto, rightPhoto, t]);

  const onPickPhoto = useCallback(
    (photo: ProgressPhotoRow) => {
      if (pickerSide === 'left') setLeftId(photo.id);
      if (pickerSide === 'right') setRightId(photo.id);
      setPickerSide(null);
    },
    [pickerSide],
  );

  const canCompare = positionPhotos.length >= 2;

  return (
    <View style={styles.flex}>
      <ScreenHeader title={t.progress.photos_compare_title} />

      <View style={styles.tabs}>
        <SegmentedTabs tabs={labels} activeIndex={activeIndex} onChange={setActiveIndex} />
      </View>

      {!canCompare ? (
        <View style={styles.content}>
          <EmptyState
            compact
            pillar="progress"
            title={t.progress.photos_compare_title}
            message={i(t.progress.photos_compare_need_two, { position: labels[activeIndex]!.toLowerCase() })}
            actionLabel={t.progress.photos_add}
            onAction={() => navigation.navigate('AddProgressPhotos')}
          />
        </View>
      ) : (
        <ScrollView
          contentContainerStyle={[styles.scroll, { paddingBottom: scrollBottom }]}
          showsVerticalScrollIndicator={false}
        >
          <View style={styles.compareRow}>
            <ComparePane
              side="left"
              label={t.progress.photos_before}
              weekLabel={t.progress.photo_week}
              photo={leftPhoto}
              url={leftPhoto ? urls[leftPhoto.photo_url] : undefined}
              onPress={() => setPickerSide('left')}
            />
            <View style={styles.divider} />
            <ComparePane
              side="right"
              label={t.progress.photos_after}
              weekLabel={t.progress.photo_week}
              photo={rightPhoto}
              url={rightPhoto ? urls[rightPhoto.photo_url] : undefined}
              onPress={() => setPickerSide('right')}
            />
          </View>

          {spanLabel ? (
            <View style={styles.spanBadge}>
              <Ionicons name="time-outline" size={14} color={colors.primary.text} />
              <AppText variant="body13Medium" color={colors.text.secondary}>
                {spanLabel}
              </AppText>
            </View>
          ) : null}

          <AppText variant="body12" color={colors.text.tertiary} align="center" style={styles.hint}>
            {t.progress.photos_compare_hint}
          </AppText>
        </ScrollView>
      )}

      <BottomSheet
        visible={pickerSide !== null}
        onClose={() => setPickerSide(null)}
        title={t.progress.photos_compare_pick}
      >
        {positionPhotos.map((photo) => {
          const selected =
            (pickerSide === 'left' && photo.id === leftId) || (pickerSide === 'right' && photo.id === rightId);
          const url = urls[photo.photo_url];
          return (
            <Pressable
              key={photo.id}
              accessibilityRole="button"
              onPress={() => onPickPhoto(photo)}
              style={[styles.pickRow, selected && { backgroundColor: colors.primary.muted }]}
            >
              {url ? (
                <Image source={{ uri: url }} style={styles.pickThumb} contentFit="cover" />
              ) : (
                <Skeleton width={48} height={48} borderRadius={radius.sm} />
              )}
              <View style={styles.pickInfo}>
                <AppText variant="body14SemiBold" color={colors.text.primary}>
                  {i(t.progress.photo_week, { n: photo.week_number })}
                </AppText>
                <AppText variant="body12" color={colors.text.tertiary}>
                  {formatDayMonth(photo.recorded_at)}
                </AppText>
              </View>
              {selected ? <Ionicons name="checkmark-circle" size={20} color={colors.primary.text} /> : null}
            </Pressable>
          );
        })}
      </BottomSheet>
    </View>
  );
}

const createPaneStyles = (colors: Colors) =>
  StyleSheet.create({
    pane: { flex: 1 },
    paneLeft: {},
    paneRight: {},
    paneHeader: {
      alignItems: 'center',
      paddingHorizontal: spacing.xs,
      paddingBottom: spacing.sm,
      gap: 2,
    },
    paneChevron: { marginTop: 2 },
    imageWrap: {
      height: 340,
      marginHorizontal: spacing.xs,
      borderRadius: radius.md,
      overflow: 'hidden',
      backgroundColor: colors.surface.elevated,
      borderWidth: 1,
      borderColor: colors.border.subtle,
    },
    image: { width: '100%', height: '100%' },
  });

const createStyles = (colors: Colors) =>
  StyleSheet.create({
    flex: { flex: 1, backgroundColor: colors.background },
    tabs: { paddingHorizontal: layout.screenPadding, marginBottom: spacing.md },
    content: { paddingHorizontal: layout.screenPadding, flex: 1 },
    scroll: { paddingHorizontal: layout.screenPadding },
    compareRow: {
      flexDirection: 'row',
    },
    divider: {
      width: StyleSheet.hairlineWidth,
      backgroundColor: colors.border.default,
      marginVertical: spacing.xl,
    },
    spanBadge: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      gap: spacing.xs,
      alignSelf: 'center',
      marginTop: spacing.lg,
      paddingHorizontal: spacing.md,
      paddingVertical: spacing.sm,
      borderRadius: radius.pill,
      backgroundColor: colors.primary.muted,
    },
    hint: { marginTop: spacing.lg, lineHeight: 18 },
    pickRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: spacing.sm,
      paddingVertical: spacing.sm,
      paddingHorizontal: spacing.xs,
      borderRadius: radius.md,
      marginBottom: spacing.xxs,
    },
    pickThumb: {
      width: 48,
      height: 48,
      borderRadius: radius.sm,
      backgroundColor: colors.surface.elevated,
    },
    pickInfo: { flex: 1 },
  });
