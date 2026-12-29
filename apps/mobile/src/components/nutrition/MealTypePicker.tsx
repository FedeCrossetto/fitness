import React from 'react';
import { ScrollView, StyleSheet } from 'react-native';
import { spacing } from '../../theme';
import { MEAL_TYPES, mealLabelKey } from '../../lib/meals';
import { useTranslation } from '../../stores/i18nStore';
import type { MealType } from '../../types/database';
import { Chip } from '../common';

/** En qué comida del día va lo que se está cargando. */
export function MealTypePicker({ value, onChange }: { value: MealType; onChange: (type: MealType) => void }): React.JSX.Element {
  const { t } = useTranslation();
  return (
    <ScrollView horizontal showsHorizontalScrollIndicator={false} keyboardShouldPersistTaps="handled" contentContainerStyle={styles.row}>
      {MEAL_TYPES.map((type) => (
        <Chip key={type} label={t.nutrition[mealLabelKey(type)]} active={type === value} onPress={() => onChange(type)} />
      ))}
    </ScrollView>
  );
}

const styles = StyleSheet.create({ row: { gap: spacing.xs } });
