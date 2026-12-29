import React, { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { formatMacroAmount, parseMacroAmount, sanitizeMacroInput, type StoredMacros } from '@reset-fitness/shared';
import { spacing } from '../../theme';
import { useTranslation } from '../../stores/i18nStore';
import { Input } from '../common';
import { decimalText } from '../../lib/number';

const EMPTY: StoredMacros = { kcal: null, protein: null, carbs: null, fat: null };

function MacroField({ label, value, onChange }: { label: string; value: number | null; onChange: (value: number | null) => void }): React.JSX.Element {
  const [text, setText] = useState('');
  return (
    <Input
      label={label}
      // Mientras valga lo mismo queda lo escrito: si no, "1," volvería a "1" y no se podrían cargar decimales.
      value={parseMacroAmount(text) === value ? text : decimalText(formatMacroAmount(value))}
      onChangeText={(raw) => {
        const next = decimalText(sanitizeMacroInput(raw));
        setText(next);
        onChange(parseMacroAmount(next));
      }}
      keyboardType="decimal-pad"
      placeholder="0"
      containerStyle={styles.field}
    />
  );
}

/** Calorías, proteínas, carbohidratos y grasas a mano. */
export function MacroFields({ value, onChange }: { value: StoredMacros | null; onChange: (value: StoredMacros) => void }): React.JSX.Element {
  const { t } = useTranslation();
  const macros = value ?? EMPTY;
  const field = (key: keyof StoredMacros, label: string): React.JSX.Element => (
    <MacroField label={label} value={macros[key]} onChange={(next) => onChange({ ...macros, [key]: next })} />
  );
  return (
    <View style={styles.rows}>
      <View style={styles.row}>
        {field('kcal', 'Kcal')}
        {field('protein', `${t.nutrition.proteins_label} (g)`)}
      </View>
      <View style={styles.row}>
        {field('carbs', `${t.nutrition.carbs_label} (g)`)}
        {field('fat', `${t.nutrition.fats_label} (g)`)}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  rows: { gap: spacing.md },
  row: { flexDirection: 'row', gap: spacing.sm },
  field: { flex: 1 },
});
