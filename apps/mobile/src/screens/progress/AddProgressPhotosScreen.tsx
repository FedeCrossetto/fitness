import React, { useCallback, useRef, useState } from 'react';
import { Alert, PanResponder, StyleSheet, View } from 'react-native';
import { Image } from 'expo-image';
import { Ionicons } from '@expo/vector-icons';
import { usePreventRemove } from '@react-navigation/native';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { layout, radius, spacing, Colors, useThemedStyles, useTheme } from '../../theme';
import { todayISO } from '../../lib/dates';
import { hapticSelect, hapticSuccess } from '../../lib/haptics';
import { AppText, Button, ScreenHeader, SegmentedTabs } from '../../components/common';
import { ProgressCamera } from '../../components/progress/ProgressCamera';
import { useTabBarScrollPadding } from '../../hooks/useTabBarScrollPadding';
import { choosePhoto } from '../../services/pickPhoto';
import { uploadPrivateImage } from '../../services/storage';
import { useAuthStore } from '../../stores/authStore';
import { useTranslation } from '../../stores/i18nStore';
import { useProgressStore } from '../../stores/progressStore';
import { useUiStore } from '../../stores/uiStore';
import type { PhotoPosition, ProgressPhotoRow } from '../../types/database';
import type { ProgressStackParamList } from '../../types/navigation';
import { PHOTO_POSITIONS } from './ProgressPhotosScreen';

type Props = NativeStackScreenProps<ProgressStackParamList, 'AddProgressPhotos'>;

/** Semanas transcurridas desde la primera foto registrada (mínimo 1). */
function computeWeekNumber(photos: ProgressPhotoRow[]): number {
  if (photos.length === 0) return 1;
  const firstDate = photos.reduce((min, p) => (p.recorded_at < min ? p.recorded_at : min), photos[0]!.recorded_at);
  const diffMs = new Date(`${todayISO()}T12:00:00`).getTime() - new Date(`${firstDate}T12:00:00`).getTime();
  return Math.max(1, Math.floor(diffMs / (7 * 24 * 3600 * 1000)) + 1);
}

/** Frente, perfil y espalda: se eligen las que se quieran y se guardan juntas. */
export function AddProgressPhotosScreen({ navigation }: Props): React.JSX.Element {
  const { colors } = useTheme();
  const { t } = useTranslation();
  const styles = useThemedStyles(createStyles);
  const scrollBottom = useTabBarScrollPadding();
  const userId = useAuthStore((s) => s.session?.user.id);
  const addPhoto = useProgressStore((s) => s.addPhoto);

  const [step, setStep] = useState(0);
  /** Elegidas y todavía sin subir. */
  const [staged, setStaged] = useState<Partial<Record<PhotoPosition, string>>>({});
  const [saving, setSaving] = useState(false);
  const [cameraVisible, setCameraVisible] = useState(false);
  const position = PHOTO_POSITIONS[step]!;
  const uri = staged[position];
  const count = Object.keys(staged).length;

  usePreventRemove(count > 0 && !saving, ({ data }) => {
    Alert.alert(t.progress.photos_leave_q, t.progress.photos_leave_msg, [
      { text: t.routines.stay, style: 'cancel' },
      { text: t.routines.leave, style: 'destructive', onPress: () => navigation.dispatch(data.action) },
    ]);
  });

  const stage = (next: string) => {
    hapticSelect();
    setStaged((current) => ({ ...current, [position]: next }));
    // Pasa sola a la vista que sigue.
    setStep((current) => Math.min(PHOTO_POSITIONS.length - 1, current + 1));
  };

  const swipe = useRef(
    PanResponder.create({
      onMoveShouldSetPanResponder: (_evt, g) => Math.abs(g.dx) > 24 && Math.abs(g.dx) > Math.abs(g.dy) * 1.5,
      onPanResponderRelease: (_evt, g) => {
        if (Math.abs(g.dx) < 50) return;
        hapticSelect();
        setStep((current) => Math.min(PHOTO_POSITIONS.length - 1, Math.max(0, current + (g.dx < 0 ? 1 : -1))));
      },
    }),
  ).current;

  const pickFromLibrary = async () => {
    const next = await choosePhoto();
    if (next) stage(next);
  };

  const onSave = useCallback(async () => {
    if (!userId) return;
    setSaving(true);
    // La semana se cuenta desde la primera foto, así que hacen falta las que ya están.
    await useProgressStore.getState().loadPhotos(userId);
    let failed = false;
    for (const item of PHOTO_POSITIONS) {
      const local = staged[item];
      if (!local) continue;
      try {
        const path = await uploadPrivateImage('progress-photos', userId, local, `${item}-${Date.now()}`);
        if (!(await addPhoto(userId, item, path, computeWeekNumber(useProgressStore.getState().photos)))) throw new Error('not_saved');
        setStaged(({ [item]: _saved, ...rest }) => rest);
      } catch (error) {
        if (__DEV__) console.warn('[progress photos]', error);
        failed = true;
      }
    }
    if (failed) {
      setSaving(false);
      useUiStore.getState().showToast('error', t.progress.photos_save_error);
      return;
    }
    hapticSuccess();
    useUiStore.getState().showToast('success', t.progress.photos_saved);
    navigation.popTo('ProgressPhotos');
  }, [userId, staged, addPhoto, navigation, t]);

  return (
    <View style={styles.flex}>
      <ScreenHeader title={t.progress.photos_add} />
      <View style={[styles.body, { paddingBottom: scrollBottom }]}>
        <SegmentedTabs
          tabs={PHOTO_POSITIONS.map((item) => `${t.progress.photo_positions[item]}${staged[item] ? ' ✓' : ''}`)}
          activeIndex={step}
          onChange={setStep}
        />
        <View style={styles.area} {...swipe.panHandlers}>
          {uri ? <Image source={{ uri }} style={StyleSheet.absoluteFill} contentFit="cover" transition={150} /> : (
            <View style={styles.hint}>
              <Ionicons name="body-outline" size={44} color={colors.text.tertiary} />
              <AppText variant="body14" color={colors.text.secondary} align="center">{t.progress.photo_hints[position]}</AppText>
            </View>
          )}
          <View style={styles.actions}>
            <Button label={uri ? t.progress.photo_retake : t.progress.photo_take} icon="camera-outline" size="md" onPress={() => setCameraVisible(true)} />
            <Button label={t.progress.photo_gallery} icon="images-outline" variant="secondary" size="md" onPress={() => void pickFromLibrary()} />
          </View>
        </View>
        <Button label={t.ui.save} loading={saving} disabled={count === 0} onPress={() => void onSave()} fullWidth />
        <AppText variant="body12" color={colors.text.tertiary} align="center">{t.progress.photos_private}</AppText>
      </View>
      <ProgressCamera
        visible={cameraVisible}
        positionLabel={t.progress.photo_positions[position]}
        onClose={() => setCameraVisible(false)}
        onCapture={(next) => { setCameraVisible(false); stage(next); }}
      />
    </View>
  );
}

const createStyles = (colors: Colors) =>
  StyleSheet.create({
    flex: { flex: 1, backgroundColor: colors.background },
    body: { flex: 1, paddingHorizontal: layout.screenPadding, gap: spacing.sm },
    area: { flex: 1, borderRadius: radius.xl, backgroundColor: colors.surface.base, overflow: 'hidden', justifyContent: 'flex-end' },
    hint: { ...StyleSheet.absoluteFill, alignItems: 'center', justifyContent: 'center', gap: spacing.md, paddingHorizontal: spacing.xl, paddingBottom: spacing.xxl },
    actions: { flexDirection: 'row', justifyContent: 'center', gap: spacing.sm, padding: spacing.md },
  });
