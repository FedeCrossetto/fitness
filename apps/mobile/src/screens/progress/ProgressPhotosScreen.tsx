import React, { useCallback, useEffect, useRef, useState } from 'react';
import { PanResponder, Pressable, StyleSheet, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { Image } from 'expo-image';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import * as ImagePicker from 'expo-image-picker';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { layout, radius, spacing, Colors, useThemedStyles, useTheme } from '../../theme';
import { todayISO } from '../../lib/dates';
import { hapticSelect, hapticSuccess } from '../../lib/haptics';
import { AppText, Button, IconButton } from '../../components/common';
import { useAuthStore } from '../../stores/authStore';
import { useProgressStore } from '../../stores/progressStore';
import { useUiStore } from '../../stores/uiStore';
import { uploadPrivateImage } from '../../services/storage';
import type { PhotoPosition, ProgressPhotoRow } from '../../types/database';
import { useTabBarScrollPadding } from '../../hooks/useTabBarScrollPadding';
import { ProgressCamera } from '../../components/progress/ProgressCamera';
import type { ProgressStackParamList } from '../../types/navigation';

type Props = NativeStackScreenProps<ProgressStackParamList, 'ProgressPhotos'>;

const POSITIONS: PhotoPosition[] = ['frente', 'perfil', 'espalda'];
const STEP_LABELS = ['Frente', 'Perfil', 'Espalda'];
const STEP_TITLES = ['Vista frontal', 'Vista de perfil', 'Vista de espalda'];
const STEP_HINTS = [
  'Asegurate de tener buena iluminación natural y fondo de pared lisa.',
  'Ponete de costado, brazos relajados al lado del cuerpo.',
  'De espaldas a la cámara, postura natural y hombros relajados.',
];

/** Semanas transcurridas desde la primera foto registrada (mínimo 1). */
function computeWeekNumber(photos: ProgressPhotoRow[]): number {
  if (photos.length === 0) return 1;
  const firstDate = photos.reduce((min, p) => (p.recorded_at < min ? p.recorded_at : min), photos[0]!.recorded_at);
  const diffMs = new Date(`${todayISO()}T12:00:00`).getTime() - new Date(`${firstDate}T12:00:00`).getTime();
  return Math.max(1, Math.floor(diffMs / (7 * 24 * 3600 * 1000)) + 1);
}

export function ProgressPhotosScreen({ navigation }: Props): React.JSX.Element {
  const { colors } = useTheme();
  const styles = useThemedStyles(createStyles);

  const insets = useSafeAreaInsets();
  const scrollBottom = useTabBarScrollPadding();

  const session = useAuthStore((s) => s.session);
  const userId = session?.user.id;

  const loadPhotos = useProgressStore((s) => s.loadPhotos);
  const addPhoto = useProgressStore((s) => s.addPhoto);

  const [step, setStep] = useState(0);
  // URIs locales elegidas por posición, pendientes de subir con "Guardar registros".
  const [staged, setStaged] = useState<Partial<Record<PhotoPosition, string>>>({});
  const [saving, setSaving] = useState(false);
  const [cameraVisible, setCameraVisible] = useState(false);

  const activePosition = POSITIONS[step]!;
  const stagedUri = staged[activePosition];
  const stagedCount = Object.keys(staged).length;

  // Se cargan las fotos existentes solo para calcular el número de semana al guardar.
  useEffect(() => {
    if (userId) void loadPhotos(userId);
  }, [userId, loadPhotos]);

  const stagePhoto = useCallback(
    (uri: string) => {
      hapticSelect();
      setStaged((prev) => ({ ...prev, [activePosition]: uri }));
      // Avanza solo al siguiente paso pendiente para guiar el flujo.
      setStep((s) => (s < POSITIONS.length - 1 ? s + 1 : s));
    },
    [activePosition]
  );

  const takePhoto = useCallback(() => {
    setCameraVisible(true);
  }, []);

  // Swipe horizontal sobre el área de captura para pasar de Frente → Perfil → Espalda.
  const swipeResponder = useRef(
    PanResponder.create({
      onMoveShouldSetPanResponder: (_evt, g) =>
        Math.abs(g.dx) > 24 && Math.abs(g.dx) > Math.abs(g.dy) * 1.5,
      onPanResponderRelease: (_evt, g) => {
        if (g.dx <= -50) {
          hapticSelect();
          setStep((s) => Math.min(POSITIONS.length - 1, s + 1));
        } else if (g.dx >= 50) {
          hapticSelect();
          setStep((s) => Math.max(0, s - 1));
        }
      },
    })
  ).current;

  const onCameraCapture = useCallback(
    (uri: string) => {
      setCameraVisible(false);
      stagePhoto(uri);
    },
    [stagePhoto]
  );

  const pickFromLibrary = useCallback(async () => {
    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ['images'],
      quality: 0.7,
      allowsEditing: true,
    });
    if (!result.canceled && result.assets[0]) {
      stagePhoto(result.assets[0].uri);
    }
  }, [stagePhoto]);

  const onSaveAll = useCallback(async () => {
    if (!userId || stagedCount === 0) return;
    setSaving(true);
    let okCount = 0;
    let failCount = 0;
    for (const position of POSITIONS) {
      const uri = staged[position];
      if (!uri) continue;
      try {
        const path = await uploadPrivateImage('progress-photos', userId, uri, `${position}-${Date.now()}`);
        const weekNumber = computeWeekNumber(useProgressStore.getState().photos);
        const ok = await addPhoto(userId, position, path, weekNumber);
        if (ok) {
          okCount += 1;
          setStaged((prev) => {
            const next = { ...prev };
            delete next[position];
            return next;
          });
        } else {
          failCount += 1;
        }
      } catch (err) {
        if (__DEV__) console.warn('[ProgressPhotos] upload failed', err);
        failCount += 1;
      }
    }
    setSaving(false);
    if (failCount === 0 && okCount > 0) {
      hapticSuccess();
      useUiStore.getState().showToast('success', okCount === 1 ? 'Foto de progreso guardada' : 'Fotos de progreso guardadas');
    } else if (failCount > 0) {
      useUiStore.getState().showToast('error', 'No pudimos subir todas las fotos. Probá de nuevo.');
    }
  }, [userId, staged, stagedCount, addPhoto]);

  return (
    <View style={[styles.flex, { paddingTop: insets.top + spacing.md }]}>
      <View style={styles.header}>
        <IconButton icon="chevron-back" onPress={() => navigation.goBack()} accessibilityLabel="Volver" />
        <View style={styles.headerTitle}>
          <AppText variant="h3" color={colors.text.primary} style={styles.titleLine}>
            CARGAR FOTOS{' '}
            <AppText variant="h3" color={colors.primary.default}>
              DE PROGRESO
            </AppText>
          </AppText>
          <AppText variant="caps11" color={colors.text.tertiary} style={styles.subtitle}>
            Tracking mental y físico
          </AppText>
        </View>
        <View style={styles.headerSpacer} />
      </View>

      <View style={[styles.body, { paddingBottom: scrollBottom }]}>
        {/* Indicador de pasos con subrayado */}
        <View style={styles.steps}>
          {STEP_LABELS.map((label, i) => {
            const active = i === step;
            const done = staged[POSITIONS[i]!] !== undefined;
            return (
              <Pressable
                key={label}
                accessibilityRole="tab"
                accessibilityState={{ selected: active }}
                onPress={() => setStep(i)}
                style={[styles.stepTab, { borderBottomColor: active ? colors.primary.default : colors.border.default }]}
              >
                <AppText
                  variant={active ? 'caps12' : 'caps11'}
                  color={active ? colors.text.primary : colors.text.tertiary}
                >
                  {label}
                  {done ? ' ✓' : ''}
                </AppText>
              </Pressable>
            );
          })}
        </View>

        {/* Área de captura */}
        <View
          style={[styles.captureArea, { borderColor: `${colors.primary.default}55` }]}
          {...swipeResponder.panHandlers}
        >
          {stagedUri ? (
            <>
              <Image source={{ uri: stagedUri }} style={styles.stagedImage} contentFit="cover" transition={150} />
              <View style={styles.stagedActions}>
                <Button label="Repetir" variant="outline" icon="refresh-outline" onPress={takePhoto} />
                <Button label="Galería" variant="outline" icon="images-outline" onPress={() => void pickFromLibrary()} />
              </View>
            </>
          ) : (
            <>
              <View style={[styles.placeholderIcon, { backgroundColor: colors.primary.muted }]}>
                <Ionicons name="person" size={36} color={colors.primary.default} />
              </View>
              <AppText variant="h3" color={colors.text.primary} style={styles.captureTitle}>
                {STEP_TITLES[step]!.toUpperCase()}
              </AppText>
              <AppText variant="body14" color={colors.text.secondary} align="center" style={styles.captureHint}>
                {STEP_HINTS[step]}
              </AppText>
              <AppText variant="caps11" color={colors.text.tertiary} align="center" style={styles.dressCode}>
                Hombres: solo short · Mujeres: short y top
              </AppText>
              <View style={styles.captureActions}>
                <Button label="Tomar foto" icon="camera-outline" onPress={takePhoto} />
                <Button label="Galería" variant="outline" onPress={() => void pickFromLibrary()} />
              </View>
            </>
          )}
        </View>

        {/* Navegación entre pasos */}
        <View style={styles.stepNav}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Paso anterior"
            disabled={step === 0}
            onPress={() => setStep((s) => Math.max(0, s - 1))}
            style={[styles.stepNavBtn, step === 0 && styles.stepNavDisabled]}
          >
            <Ionicons name="arrow-back" size={18} color={colors.text.tertiary} />
            <AppText variant="caps11" color={colors.text.tertiary}>
              Anterior
            </AppText>
          </Pressable>
          <View style={styles.dots}>
            {POSITIONS.map((_, i) => (
              <View
                key={i}
                style={[
                  styles.dot,
                  { backgroundColor: i === step ? colors.primary.default : colors.surface.elevated },
                ]}
              />
            ))}
          </View>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Paso siguiente"
            disabled={step === POSITIONS.length - 1}
            onPress={() => setStep((s) => Math.min(POSITIONS.length - 1, s + 1))}
            style={[styles.stepNavBtn, step === POSITIONS.length - 1 && styles.stepNavDisabled]}
          >
            <AppText variant="caps11" color={colors.primary.default}>
              Siguiente
            </AppText>
            <Ionicons name="arrow-forward" size={18} color={colors.primary.default} />
          </Pressable>
        </View>

        {/* CTA global */}
        <Button
          label={saving ? 'Guardando…' : 'Guardar registros'}
          loading={saving}
          disabled={stagedCount === 0}
          onPress={() => void onSaveAll()}
          fullWidth
          style={styles.cta}
        />
        <AppText variant="caps11" color={colors.text.disabled} align="center" style={styles.privacyNote}>
          Tus fotos son privadas y seguras
        </AppText>
      </View>

      <ProgressCamera
        visible={cameraVisible}
        positionLabel={STEP_TITLES[step]!}
        onClose={() => setCameraVisible(false)}
        onCapture={onCameraCapture}
      />
    </View>
  );
}

const createStyles = (colors: Colors) => StyleSheet.create({
  flex: { flex: 1, backgroundColor: colors.background },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: layout.screenPadding,
  },
  headerSpacer: { width: layout.minHitTarget },
  headerTitle: { flex: 1, marginLeft: spacing.xs },
  titleLine: { letterSpacing: -0.5 },
  subtitle: { marginTop: 2, letterSpacing: 1.5 },
  body: {
    flex: 1,
    paddingHorizontal: layout.screenPadding,
    paddingTop: spacing.sm,
  },
  steps: {
    flexDirection: 'row',
    gap: spacing.xs,
    marginBottom: spacing.md,
  },
  stepTab: {
    flex: 1,
    alignItems: 'center',
    paddingBottom: spacing.sm,
    borderBottomWidth: 2,
    minHeight: layout.minHitTarget - 12,
    justifyContent: 'flex-end',
  },
  captureArea: {
    flex: 1,
    borderRadius: radius.xl,
    borderWidth: 2,
    borderStyle: 'dashed',
    backgroundColor: colors.surface.base,
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
    padding: spacing.lg,
  },
  stagedImage: {
    ...StyleSheet.absoluteFillObject,
  },
  stagedActions: {
    position: 'absolute',
    bottom: spacing.lg,
    flexDirection: 'row',
    gap: spacing.sm,
  },
  placeholderIcon: {
    width: 80,
    height: 80,
    borderRadius: radius.xl,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: spacing.lg,
  },
  captureTitle: { marginBottom: spacing.sm },
  captureHint: { maxWidth: 280, lineHeight: 22, marginBottom: spacing.sm },
  dressCode: { maxWidth: 280, lineHeight: 16, letterSpacing: 1, marginBottom: spacing.xl },
  captureActions: {
    flexDirection: 'row',
    gap: spacing.sm,
  },
  stepNav: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: spacing.sm,
    marginBottom: spacing.sm,
  },
  stepNavBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
    paddingVertical: spacing.sm,
    paddingHorizontal: spacing.xs,
    minHeight: layout.minHitTarget - 8,
  },
  stepNavDisabled: { opacity: 0.35 },
  dots: { flexDirection: 'row', gap: spacing.xs },
  dot: { width: 6, height: 6, borderRadius: 3 },
  cta: { marginTop: spacing.xs },
  privacyNote: { marginTop: spacing.sm, letterSpacing: 1.5 },
});
