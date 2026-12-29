import React, { useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { platesPerSide } from '@reset-fitness/shared';
import { Colors, spacing, useTheme, useThemedStyles } from '../../../theme';
import { useTranslation } from '../../../stores/i18nStore';
import { AppText, BottomSheet, Chip, IconButton, Input } from '../../common';
import { decimalText } from '../../../lib/number';

const BARS = [20, 15, 10, 0];
/** Colores de los discos olímpicos. */
const PLATE_STYLE: Record<number, { color: string; height: number; width: number }> = {
  25: { color: '#D92D20', height: 116, width: 24 },
  20: { color: '#2563EB', height: 116, width: 22 },
  15: { color: '#FACC15', height: 100, width: 20 },
  10: { color: '#16A34A', height: 84, width: 18 },
  5: { color: '#F5F5F5', height: 66, width: 16 },
  2.5: { color: '#52525B', height: 52, width: 14 },
  1.25: { color: '#A1A1AA', height: 42, width: 12 },
};

interface PlateCalculatorSheetProps {
  visible: boolean;
  initialKg: number | null;
  subtitle?: string;
  onClose: () => void;
}

/** Qué discos poner de cada lado de la barra. */
export function PlateCalculatorSheet({ visible, initialKg, subtitle, onClose }: PlateCalculatorSheetProps): React.JSX.Element {
  const { colors } = useTheme();
  const { t, i18n } = useTranslation();
  const styles = useThemedStyles(createStyles);
  const [bar, setBar] = useState(20);
  const [text, setText] = useState('');

  useEffect(() => {
    if (visible) setText(decimalText(initialKg ?? 60));
  }, [visible, initialKg]);

  const total = Number.parseFloat(text.replace(',', '.')) || 0;
  const { plates, missing } = platesPerSide(Math.min(total, 500), bar);
  const step = (delta: number) => setText(decimalText(Math.max(0, total + delta)));
  const counts = [...new Set(plates)].map((plate) => `${plates.filter((p) => p === plate).length} × ${decimalText(plate)}`);

  return (
    <BottomSheet visible={visible} onClose={onClose} title={t.training.plate_calculator} subtitle={subtitle}>
      <View style={styles.weightRow}>
        <IconButton icon="remove" onPress={() => step(-2.5)} accessibilityLabel="-2,5 kg" />
        <Input
          label={t.training.plate_total}
          value={text}
          onChangeText={setText}
          keyboardType="decimal-pad"
          selectTextOnFocus
          maxLength={6}
          containerStyle={styles.input}
        />
        <IconButton icon="add" onPress={() => step(2.5)} accessibilityLabel="+2,5 kg" />
      </View>
      <View style={styles.bars}>
        {BARS.map((value) => (
          <Chip key={value} label={value ? `${t.training.plate_bar} ${value} kg` : t.training.plate_no_bar} active={bar === value} onPress={() => setBar(value)} />
        ))}
      </View>

      <View style={styles.drawing} accessible accessibilityLabel={`${t.training.plate_per_side}: ${counts.join(', ') || t.training.plate_only_bar}`}>
        <View style={styles.rod} />
        <View style={styles.collar} />
        {plates.map((plate, i) => {
          const look = PLATE_STYLE[plate]!;
          return <View key={i} style={[styles.plate, { height: look.height, width: look.width, backgroundColor: look.color }]} />;
        })}
        <View style={styles.sleeve} />
      </View>

      <AppText variant="caps12" color={colors.text.tertiary} align="center">{t.training.plate_per_side}</AppText>
      <AppText variant="h3" color={colors.text.primary} align="center" style={styles.result}>
        {counts.join('  +  ') || t.training.plate_only_bar}
      </AppText>
      {missing > 0 ? (
        <AppText variant="body13" color={colors.states.warning} align="center">{i18n(t.training.plate_missing, { n: decimalText(missing) })}</AppText>
      ) : null}
    </BottomSheet>
  );
}

const createStyles = (colors: Colors) =>
  StyleSheet.create({
    weightRow: { flexDirection: 'row', alignItems: 'flex-end', gap: spacing.sm },
    input: { flex: 1 },
    bars: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.xs, marginTop: spacing.md },
    drawing: { height: 140, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 2, marginVertical: spacing.sm },
    rod: { width: 56, height: 8, backgroundColor: colors.border.strong, borderTopLeftRadius: 4, borderBottomLeftRadius: 4 },
    collar: { width: 8, height: 26, borderRadius: 2, backgroundColor: colors.text.tertiary },
    plate: { borderRadius: 4, borderWidth: 1, borderColor: 'rgba(0,0,0,0.25)' },
    sleeve: { width: 32, height: 14, backgroundColor: colors.border.strong, borderTopRightRadius: 4, borderBottomRightRadius: 4 },
    result: { marginTop: spacing.xxs, marginBottom: spacing.xs },
  });
