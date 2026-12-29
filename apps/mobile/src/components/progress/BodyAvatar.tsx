import React from 'react';
import { Image, StyleSheet, View } from 'react-native';
import { spacing, useTheme } from '../../theme';
import { bodyModels } from '../../theme/illustrations';
import { decimal } from '../../lib/number';
import { AppText } from '../common';
import { useTranslation } from '../../stores/i18nStore';
import type { BodyMeasurementField } from '@reset-fitness/shared';
import type { BodyMeasurementRow } from '../../types/database';

export type BodyGender = 'male' | 'female';

/** La figura con el último valor de cada medida principal al costado. */
export function BodyAvatar({ measurements, gender }: { measurements: BodyMeasurementRow[]; gender: BodyGender }): React.JSX.Element {
  const { colors } = useTheme();
  const { t } = useTranslation();
  // Cada medida puede ser de un día distinto. Izquierda y derecha van juntas si no coinciden.
  const label = (title: string, ...fields: BodyMeasurementField[]) => {
    const values = [...new Set(fields.flatMap((field) => measurements.find((row) => row[field] != null)?.[field] ?? []))];
    return (
      <View style={styles.label}>
        <AppText variant="body12" color={colors.text.tertiary}>{title}</AppText>
        <AppText variant="body14SemiBold" color={colors.text.primary}>{values.length > 0 ? `${values.map((value) => decimal(value)).join(' / ')} cm` : '—'}</AppText>
      </View>
    );
  };
  return (
    <View style={styles.row}>
      <View style={styles.side}>
        {label(t.progress.measure_names.arms_cm, 'left_bicep_cm', 'right_bicep_cm')}
        {label(t.progress.measure_names.waist_cm, 'waist_cm')}
      </View>
      <Image source={bodyModels[gender]} style={styles.body} resizeMode="contain" accessibilityIgnoresInvertColors />
      <View style={styles.side}>
        {label(t.progress.measure_names.chest_cm, 'chest_cm')}
        {label(t.progress.measure_names.hips_cm, 'hips_cm')}
        {label(t.progress.measure_names.legs_cm, 'left_thigh_cm', 'right_thigh_cm')}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center' },
  side: { flex: 1, justifyContent: 'space-around', alignSelf: 'stretch', paddingVertical: spacing.lg },
  label: { gap: 2 },
  body: { width: 132, height: 248 },
});
