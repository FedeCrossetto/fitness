import React, { useCallback, useMemo, useState } from 'react';
import { Alert, Pressable, RefreshControl, ScrollView, StyleSheet, View } from 'react-native';
import { Image } from 'expo-image';
import { useFocusEffect } from '@react-navigation/native';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { layout, radius, spacing, Colors, useThemedStyles, useTheme } from '../../theme';
import { formatDayMonth } from '../../lib/dates';
import { needsPro } from '../../lib/freeLimits';
import { hapticWarning } from '../../lib/haptics';
import { Button, AppText, CardSkeleton, EmptyState, ErrorState, IconButton, ListRow, ScreenHeader } from '../../components/common';
import { PhotoViewer } from '../../components/progress/PhotoViewer';
import { useSignedUrls } from '../../hooks/useSignedUrls';
import { useTabBarScrollPadding } from '../../hooks/useTabBarScrollPadding';
import { useAuthStore } from '../../stores/authStore';
import { useTranslation } from '../../stores/i18nStore';
import { useProgressStore } from '../../stores/progressStore';
import { useUiStore } from '../../stores/uiStore';
import type { PhotoPosition, ProgressPhotoRow } from '../../types/database';
import type { ProgressStackParamList } from '../../types/navigation';

type Props = NativeStackScreenProps<ProgressStackParamList, 'ProgressPhotos'>;

export const PHOTO_POSITIONS: PhotoPosition[] = ['frente', 'perfil', 'espalda'];

/** Las fotos de progreso guardadas, por día: verlas, compararlas, borrarlas y sumar nuevas. */
export function ProgressPhotosScreen({ navigation }: Props): React.JSX.Element {
  const { colors } = useTheme();
  const { t, i18n } = useTranslation();
  const styles = useThemedStyles(createStyles);
  const scrollBottom = useTabBarScrollPadding();
  const userId = useAuthStore((s) => s.session?.user.id);
  const photos = useProgressStore((s) => s.photos);
  const failed = useProgressStore((s) => s.photosFailed);
  const loading = useProgressStore((s) => s.photosLoading);
  const loadPhotos = useProgressStore((s) => s.loadPhotos);
  const deletePhoto = useProgressStore((s) => s.deletePhoto);
  const urls = useSignedUrls('progress-photos', photos.map((photo) => photo.photo_url));
  const [open, setOpen] = useState<ProgressPhotoRow | null>(null);

  const load = useCallback(() => { if (userId) void loadPhotos(userId); }, [userId, loadPhotos]);
  useFocusEffect(load);

  const days = useMemo(() => {
    const byDay = new Map<string, ProgressPhotoRow[]>();
    for (const photo of photos) byDay.set(photo.recorded_at, [...(byDay.get(photo.recorded_at) ?? []), photo]);
    return [...byDay].map(([date, rows]) => ({
      date,
      week: rows[0]!.week_number,
      photos: rows.sort((a, b) => PHOTO_POSITIONS.indexOf(a.position) - PHOTO_POSITIONS.indexOf(b.position)),
    }));
  }, [photos]);
  // Se compara con la posición que más fotos tenga.
  const comparable = PHOTO_POSITIONS
    .map((position) => ({ position, count: photos.filter((photo) => photo.position === position).length }))
    .sort((a, b) => b.count - a.count)[0]!;

  const add = () => { if (!needsPro('photos')) navigation.navigate('AddProgressPhotos'); };
  const remove = (photo: ProgressPhotoRow) => {
    hapticWarning();
    Alert.alert(t.progress.photo_delete_q, t.progress.photo_delete_msg, [
      { text: t.ui.cancel, style: 'cancel' },
      {
        text: t.ui.delete,
        style: 'destructive',
        onPress: () => {
          setOpen(null);
          void deletePhoto(photo.id, photo.photo_url).then((ok) => {
            useUiStore.getState().showToast(ok ? 'success' : 'error', ok ? t.progress.photo_deleted : t.progress.photo_delete_error);
          });
        },
      },
    ]);
  };

  return (
    <View style={styles.flex}>
      <ScreenHeader
        title={t.progress.photos}
        right={photos.length > 0 ? <IconButton icon="add" onPress={add} accessibilityLabel={t.progress.photos_add} /> : undefined}
      />
      <ScrollView
        contentContainerStyle={[styles.content, { paddingBottom: scrollBottom }]}
        refreshControl={<RefreshControl refreshing={false} onRefresh={load} tintColor={colors.primary.default} />}
      >
        {photos.length === 0 ? (
          loading ? <CardSkeleton /> : failed ? <ErrorState message={t.progress.photos_error} onRetry={load} /> : (
            <>
              <EmptyState compact hideIllustration title={t.progress.photos_empty} message={t.progress.photos_empty_sub} />
              <Button label={t.progress.photos_add} icon="camera-outline" onPress={add} fullWidth />
            </>
          )
        ) : (
          <>
            {comparable.count > 1 ? (
              <ListRow icon="git-compare-outline" label={t.progress.photos_compare_title} onPress={() => navigation.navigate('ProgressPhotoCompare', { position: comparable.position })} />
            ) : null}
            {days.map((day) => (
              <View key={day.date} style={styles.day}>
                <View style={styles.dayHead}>
                  <AppText variant="body16SemiBold" color={colors.text.primary}>{formatDayMonth(day.date)}</AppText>
                  <AppText variant="body13" color={colors.text.tertiary}>{i18n(t.progress.photo_week, { n: day.week })}</AppText>
                </View>
                <View style={styles.grid}>
                  {day.photos.map((photo) => (
                    <Pressable
                      key={photo.id}
                      accessibilityRole="imagebutton"
                      accessibilityLabel={`${t.progress.photo_positions[photo.position]}, ${formatDayMonth(photo.recorded_at)}`}
                      onPress={() => setOpen(photo)}
                      style={({ pressed }) => [styles.cell, pressed && styles.pressed]}
                    >
                      <Image source={urls[photo.photo_url] ? { uri: urls[photo.photo_url] } : null} style={styles.thumb} contentFit="cover" transition={150} />
                      <AppText variant="body12" color={colors.text.tertiary} align="center">{t.progress.photo_positions[photo.position]}</AppText>
                    </Pressable>
                  ))}
                </View>
              </View>
            ))}
          </>
        )}
        <AppText variant="body12" color={colors.text.tertiary} align="center" style={styles.note}>{t.progress.photos_private}</AppText>
      </ScrollView>
      {open ? (
        <PhotoViewer
          url={urls[open.photo_url]}
          title={t.progress.photo_positions[open.position]}
          subtitle={formatDayMonth(open.recorded_at)}
          onClose={() => setOpen(null)}
          onDelete={() => remove(open)}
        />
      ) : null}
    </View>
  );
}

const createStyles = (colors: Colors) =>
  StyleSheet.create({
    flex: { flex: 1, backgroundColor: colors.background },
    content: { paddingHorizontal: layout.screenPadding, paddingTop: spacing.xs },
    day: { marginTop: spacing.lg },
    dayHead: { flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between', marginBottom: spacing.sm },
    grid: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.xs },
    cell: { width: '31%', gap: spacing.xxs },
    pressed: { opacity: 0.8 },
    thumb: { width: '100%', aspectRatio: 3 / 4, borderRadius: radius.md, backgroundColor: colors.surface.elevated },
    note: { marginTop: spacing.xl },
  });
