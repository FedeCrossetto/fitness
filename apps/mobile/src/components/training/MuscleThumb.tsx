import React from 'react';
import { StyleSheet, View } from 'react-native';
import { Image } from 'expo-image';
import { Ionicons } from '@expo/vector-icons';
import type { BodyZoneId } from '@reset-fitness/shared';
import { Colors, useTheme, useThemedStyles } from '../../theme';
import { WORKED_ZONE_IMAGES, type BodyZoneGender } from '../../theme/workedZoneAssets';

/** Recorte de 176×176 sobre la imagen de 352×440 (frente a la izquierda, espalda a la derecha). */
const CROP = 176;
const BACK = new Set<string>(['dorsales', 'triceps', 'trapecios', 'lumbar', 'isquiotibiales', 'gluteos', 'gemelos', 'Abductores']);
const TOP: Record<string, number> = {
  cuadriceps: 170, isquiotibiales: 185, gluteos: 130, gemelos: 262, abdominales: 62, oblicuos: 62, antebrazos: 90, lumbar: 62,
  Cuello: 0, Abductores: 130, Aductores: 160, 'Flexores de cadera': 110, Tibiales: 262,
};
/** Músculos sin zona propia en el modelo: manchas [x, y, ancho, alto] sobre el cuerpo. */
const SPOTS: Record<string, [number, number, number, number][]> = {
  Cuello: [[88, 64, 24, 20]],
  Abductores: [[226, 176, 20, 26], [302, 176, 20, 26]],
  Aductores: [[74, 236, 14, 44], [102, 236, 14, 44]],
  'Flexores de cadera': [[66, 190, 18, 28], [110, 190, 18, 28]],
  Tibiales: [[56, 346, 12, 56], [120, 346, 12, 56]],
};

/** Miniatura del cuerpo 3D con un músculo pintado, para elegir por músculo. */
export function MuscleThumb({ value, zone, gender, size = 64 }: {
  value: string;
  zone: BodyZoneId | null;
  gender: BodyZoneGender;
  size?: number;
}): React.JSX.Element {
  const { colors } = useTheme();
  const styles = useThemedStyles(createStyles);
  const frame = { width: size, height: size, borderRadius: size / 2 };
  if (!zone && !SPOTS[value]) {
    return (
      <View style={[styles.frame, styles.center, frame]}>
        <Ionicons name={value === 'Cardio' ? 'heart' : 'body'} size={size * 0.45} color={colors.text.secondary} />
      </View>
    );
  }
  const key = zone ?? value;
  const k = size / CROP;
  const x = BACK.has(key) ? CROP : 0;
  const y = TOP[key] ?? 40;
  const image = { position: 'absolute' as const, width: 352 * k, height: 440 * k, left: -x * k, top: -y * k };
  return (
    <View style={[styles.frame, frame]}>
      <Image source={WORKED_ZONE_IMAGES[gender].base} style={image} contentFit="fill" />
      {zone ? <Image source={WORKED_ZONE_IMAGES[gender][zone]} style={image} contentFit="fill" /> : null}
      {zone ? null : SPOTS[value]?.map(([cx, cy, w, h]) => (
        <View key={cx} style={[styles.spot, { left: (cx - w / 2 - x) * k, top: (cy - h / 2 - y) * k, width: w * k, height: h * k, borderRadius: w * k }]} />
      ))}
    </View>
  );
}

const createStyles = (colors: Colors) => StyleSheet.create({
  frame: { overflow: 'hidden', backgroundColor: colors.surface.elevated },
  center: { alignItems: 'center', justifyContent: 'center' },
  spot: { position: 'absolute', backgroundColor: 'rgba(255, 92, 92, 0.7)' },
});
