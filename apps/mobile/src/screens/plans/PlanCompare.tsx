import React from 'react';
import { StyleSheet, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { AppText } from '../../components/common';
import { useTranslation } from '../../stores/i18nStore';
import { plan } from './planParts';

/** Qué trae la versión gratis y qué trae Pro. */
export function PlanCompare(): React.JSX.Element {
  const { t } = useTranslation();
  return (
    <View>
      <View style={styles.row}>
        <View style={styles.flex} />
        <AppText variant="body13SemiBold" color={plan.soft} align="center" style={styles.cell}>{t.plans.free}</AppText>
        <AppText variant="body13SemiBold" color={plan.lime} align="center" style={styles.cell}>{t.plans.pro}</AppText>
      </View>
      {t.plans.compare.map(({ label, free, pro }) => (
        <View key={label} style={[styles.row, styles.line]}>
          <AppText variant="body14" color={plan.text} style={styles.flex}>{label}</AppText>
          <Cell value={free} color={plan.soft} />
          <Cell value={pro} color={plan.text} />
        </View>
      ))}
    </View>
  );
}

function Cell({ value, color }: { value: string | boolean; color: string }): React.JSX.Element {
  return (
    <View style={styles.cell}>
      {typeof value === 'string'
        ? <AppText variant="body13" color={color} align="center">{value}</AppText>
        : <Ionicons name={value ? 'checkmark' : 'remove'} size={18} color={value ? plan.lime : plan.faint} style={styles.cellIcon} />}
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  row: { flexDirection: 'row', alignItems: 'center', minHeight: 42 },
  line: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: plan.line },
  cell: { width: 82 },
  cellIcon: { alignSelf: 'center' },
});
