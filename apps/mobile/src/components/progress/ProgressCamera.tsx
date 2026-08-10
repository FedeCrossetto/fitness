import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Modal, Pressable, StyleSheet, View } from 'react-native';
import { CameraView, useCameraPermissions, type CameraType } from 'expo-camera';
import { Ionicons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { radius, spacing, useTheme } from '../../theme';
import { AppText, Button } from '../common';
import { hapticSelect } from '../../lib/haptics';

const TIMER_OPTIONS = [0, 3, 10] as const;
type TimerOption = (typeof TIMER_OPTIONS)[number];

interface ProgressCameraProps {
  visible: boolean;
  /** Etiqueta de la vista que se está capturando (Frente / Perfil / Espalda). */
  positionLabel: string;
  onClose: () => void;
  onCapture: (uri: string) => void;
}

/**
 * Cámara propia para fotos de progreso: temporizador (off/3s/10s), cambio de
 * cámara, guías de alineación y disparador — sin salir a la cámara del sistema.
 */
export function ProgressCamera({ visible, positionLabel, onClose, onCapture }: ProgressCameraProps): React.JSX.Element {
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();

  const [permission, requestPermission] = useCameraPermissions();
  const cameraRef = useRef<CameraView>(null);

  const [facing, setFacing] = useState<CameraType>('back');
  const [timer, setTimer] = useState<TimerOption>(0);
  const [countdown, setCountdown] = useState<number | null>(null);
  const [guides, setGuides] = useState(true);
  const [capturing, setCapturing] = useState(false);
  const countdownRef = useRef<ReturnType<typeof setInterval> | null>(null);

  // Al cerrar se cancela cualquier cuenta regresiva pendiente.
  useEffect(() => {
    if (!visible) {
      if (countdownRef.current) clearInterval(countdownRef.current);
      countdownRef.current = null;
      setCountdown(null);
      setCapturing(false);
    }
  }, [visible]);

  const capture = useCallback(async () => {
    if (capturing) return;
    setCapturing(true);
    try {
      const photo = await cameraRef.current?.takePictureAsync({ quality: 0.7 });
      if (photo?.uri) onCapture(photo.uri);
    } finally {
      setCapturing(false);
    }
  }, [capturing, onCapture]);

  const onShutter = useCallback(() => {
    hapticSelect();
    if (countdown !== null) {
      // Un segundo toque durante la cuenta regresiva la cancela.
      if (countdownRef.current) clearInterval(countdownRef.current);
      countdownRef.current = null;
      setCountdown(null);
      return;
    }
    if (timer === 0) {
      void capture();
      return;
    }
    setCountdown(timer);
    countdownRef.current = setInterval(() => {
      setCountdown((prev) => {
        if (prev === null) return null;
        if (prev <= 1) {
          if (countdownRef.current) clearInterval(countdownRef.current);
          countdownRef.current = null;
          void capture();
          return null;
        }
        hapticSelect();
        return prev - 1;
      });
    }, 1000);
  }, [countdown, timer, capture]);

  return (
    <Modal visible={visible} animationType="slide" onRequestClose={onClose}>
      <View style={styles.root}>
        {permission?.granted ? (
          <CameraView ref={cameraRef} style={StyleSheet.absoluteFillObject} facing={facing} />
        ) : (
          <View style={styles.permission}>
            <Ionicons name="camera-outline" size={48} color={colors.primary.default} />
            <AppText variant="body16" color="#fff" align="center" style={styles.permissionText}>
              Necesitamos acceso a la cámara para tomar tu foto de progreso.
            </AppText>
            <Button label="Permitir cámara" onPress={() => void requestPermission()} />
          </View>
        )}

        {/* Guías de alineación (grilla + líneas de referencia corporal) */}
        {permission?.granted && guides ? (
          <View style={StyleSheet.absoluteFillObject} pointerEvents="none">
            <View style={[styles.vLine, { left: '33%' }]} />
            <View style={[styles.vLine, { left: '66%' }]} />
            <View style={[styles.hGuide, { top: '22%' }]}>
              <AppText variant="caps11" color="rgba(255,255,255,0.85)" style={styles.guideLabel}>
                Ojos
              </AppText>
            </View>
            <View style={[styles.hGuide, { top: '58%' }]}>
              <AppText variant="caps11" color="rgba(255,255,255,0.85)" style={styles.guideLabel}>
                Cadera
              </AppText>
            </View>
          </View>
        ) : null}

        {/* Etiqueta de la vista actual */}
        <View style={[styles.topBar, { top: insets.top + spacing.md }]} pointerEvents="none">
          <AppText variant="caps12" color={colors.primary.default}>
            {positionLabel}
          </AppText>
        </View>

        {/* Cuenta regresiva */}
        {countdown !== null ? (
          <View style={styles.countdownOverlay} pointerEvents="none">
            <AppText variant="metricLarge" color="#fff" style={styles.countdownText}>
              {countdown}
            </AppText>
          </View>
        ) : null}

        {/* Controles inferiores */}
        <View style={[styles.controls, { paddingBottom: insets.bottom + spacing.lg }]}>
          {/* Selector de temporizador */}
          <View style={styles.timerRow}>
            {TIMER_OPTIONS.map((option) => {
              const active = timer === option;
              return (
                <Pressable
                  key={option}
                  accessibilityRole="button"
                  accessibilityLabel={option === 0 ? 'Sin temporizador' : `Temporizador ${option} segundos`}
                  onPress={() => {
                    hapticSelect();
                    setTimer(option);
                  }}
                  style={styles.timerOption}
                >
                  <AppText
                    variant={active ? 'body16SemiBold' : 'body16'}
                    color={active ? colors.primary.default : 'rgba(255,255,255,0.8)'}
                  >
                    {option === 0 ? 'Off' : `${option}s`}
                  </AppText>
                </Pressable>
              );
            })}
          </View>

          <View style={styles.actionsRow}>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Cancelar"
              onPress={onClose}
              style={styles.sideAction}
            >
              <AppText variant="body16" color="#fff">
                Cancelar
              </AppText>
            </Pressable>

            <Pressable
              accessibilityRole="button"
              accessibilityLabel={countdown !== null ? 'Cancelar cuenta regresiva' : 'Tomar foto'}
              onPress={onShutter}
              disabled={!permission?.granted || capturing}
              style={({ pressed }) => [styles.shutter, pressed && { opacity: 0.8 }]}
            >
              <View style={[styles.shutterInner, countdown !== null && { backgroundColor: colors.primary.default }]} />
            </Pressable>

            <View style={styles.sideButtons}>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Cambiar de cámara"
                onPress={() => {
                  hapticSelect();
                  setFacing((f) => (f === 'back' ? 'front' : 'back'));
                }}
                style={styles.iconAction}
              >
                <Ionicons name="camera-reverse-outline" size={26} color="#fff" />
              </Pressable>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={guides ? 'Ocultar guías' : 'Mostrar guías'}
                onPress={() => {
                  hapticSelect();
                  setGuides((g) => !g);
                }}
                style={styles.iconAction}
              >
                <Ionicons name="grid-outline" size={24} color={guides ? '#fff' : 'rgba(255,255,255,0.4)'} />
              </Pressable>
            </View>
          </View>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: '#000' },
  permission: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.lg,
    padding: spacing.xl,
  },
  permissionText: { maxWidth: 280 },
  vLine: {
    position: 'absolute',
    top: 0,
    bottom: 0,
    width: StyleSheet.hairlineWidth,
    backgroundColor: 'rgba(255,255,255,0.5)',
  },
  hGuide: {
    position: 'absolute',
    left: 0,
    right: 0,
    height: StyleSheet.hairlineWidth,
    backgroundColor: 'rgba(255,255,255,0.5)',
  },
  guideLabel: {
    position: 'absolute',
    left: spacing.md,
    bottom: spacing.xxs,
  },
  topBar: {
    position: 'absolute',
    alignSelf: 'center',
    backgroundColor: 'rgba(0,0,0,0.45)',
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.xs,
    borderRadius: radius.pill,
  },
  countdownOverlay: {
    ...StyleSheet.absoluteFillObject,
    alignItems: 'center',
    justifyContent: 'center',
  },
  countdownText: {
    fontSize: 96,
    lineHeight: 104,
    textShadowColor: 'rgba(0,0,0,0.6)',
    textShadowRadius: 12,
  },
  controls: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    backgroundColor: 'rgba(0,0,0,0.72)',
    paddingTop: spacing.md,
    paddingHorizontal: spacing.lg,
  },
  timerRow: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
    gap: spacing.lg,
    marginBottom: spacing.md,
  },
  timerOption: {
    paddingVertical: spacing.xs,
    paddingHorizontal: spacing.xs,
  },
  actionsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  sideAction: {
    width: 90,
    paddingVertical: spacing.sm,
  },
  shutter: {
    width: 76,
    height: 76,
    borderRadius: 38,
    borderWidth: 4,
    borderColor: '#fff',
    alignItems: 'center',
    justifyContent: 'center',
  },
  shutterInner: {
    width: 60,
    height: 60,
    borderRadius: 30,
    backgroundColor: '#fff',
  },
  sideButtons: {
    width: 90,
    flexDirection: 'row',
    justifyContent: 'flex-end',
    gap: spacing.sm,
  },
  iconAction: {
    width: 44,
    height: 44,
    borderRadius: radius.pill,
    backgroundColor: 'rgba(255,255,255,0.14)',
    alignItems: 'center',
    justifyContent: 'center',
  },
});
