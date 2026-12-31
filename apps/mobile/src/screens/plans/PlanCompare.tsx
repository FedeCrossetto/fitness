import React from 'react';
import { StyleSheet, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { AppText } from '../../components/common';
import { useTranslation } from '../../stores/i18nStore';
import { plan } from './planParts';

/** Qué trae la versión gratis y qué trae Pro. `light` es para la hoja clara de la compra. */
export function PlanCompare({ light = false }: { light?: boolean }): React.JSX.Element {
  const { t } = useTranslation();
  const text = light ? INK : plan.text;
  const soft = light ? 'rgba(14,14,14,0.5)' : plan.soft;
  const line = light ? styles.lineLight : styles.line;
  return (
    <View>
      {light ? <View pointerEvents="none" style={styles.column} /> : null}
      <View style={styles.row}>
        <View style={styles.flex} />
        <AppText variant="body13SemiBold" color={soft} align="center" style={styles.cell}>{t.plans.free}</AppText>
        <AppText variant="body13SemiBold" color={light ? INK : plan.lime} align="center" style={styles.cell}>{t.plans.pro}</AppText>
      </View>
      {t.plans.compare.map(({ label, free, pro }) => (
        <View key={label} style={[styles.row, line]}>
          <AppText variant="body14" color={text} style={styles.flex}>{label}</AppText>
          <Cell value={free} color={soft} light={light} />
          <Cell value={pro} color={text} light={light} strong />
        </View>
      ))}
    </View>
  );
}

function Cell({ value, color, light, strong = false }: { value: string | boolean; color: string; light: boolean; strong?: boolean }): React.JSX.Element {
  return (
    <View style={styles.cell}>
      {typeof value === 'string'
        ? <AppText variant={light && strong ? 'body13SemiBold' : 'body13'} color={color} align="center">{value}</AppText>
        : <Ionicons name={value ? 'checkmark' : 'remove'} size={18} color={light ? (value ? color : 'rgba(14,14,14,0.25)') : value ? plan.lime : plan.faint} style={styles.cellIcon} />}
    </View>
  );
}

const INK = '#0E0E0E';

const styles = StyleSheet.create({
  flex: { flex: 1 },
  row: { flexDirection: 'row', alignItems: 'center', minHeight: 42 },
  line: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: plan.line },
  lineLight: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: 'rgba(14,14,14,0.12)' },
  /** Franja lima detrás de la columna de Pro. */
  column: { position: 'absolute', top: 0, bottom: 0, right: 0, width: 82, borderRadius: 18, backgroundColor: 'rgba(193,237,0,0.38)' },
  cell: { width: 82 },
  cellIcon: { alignSelf: 'center' },
});
