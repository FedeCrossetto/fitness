import React from 'react';
import { ActivityIndicator, Pressable, StyleSheet, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { AppText } from '../../components/common';
import { hapticSelect } from '../../lib/haptics';
import { formatUsd, planMonths, savedMonths } from '../../lib/plans';
import { useTranslation } from '../../stores/i18nStore';
import type { StoreProduct } from '../../services/applePro';
import type { PlanRow } from '../../types/database';
import { CoachingCard } from './CoachingCard';
import { Headline, plan } from './planParts';

interface ProPlansProps {
  /** null = cargando. */
  plans: PlanRow[] | null;
  /** Precios del App Store, si lo cobra Apple. */
  prices: Map<string, StoreProduct> | null | undefined;
  selected: PlanRow | undefined;
  onSelect: (planId: string) => void;
  /** Con esto se ofrece el coaching. */
  onCoaching?: () => void;
}

/** Reset Pro: anual o mensual, y qué cambia con respecto a la versión gratis. */
export function ProPlans({ plans, prices, selected, onSelect, onCoaching }: ProPlansProps): React.JSX.Element {
  const { t, i18n } = useTranslation();
  const monthly = plans?.find((p) => planMonths(p) === 1);
  // El que más conviene, primero.
  const options = plans ? [...plans].sort((a, b) => b.duration_days - a.duration_days) : [];
  const yearly = plans?.find((p) => planMonths(p) > 1);
  const amount = (p: PlanRow) => prices?.get(p.id)?.amount ?? p.price_usd ?? 0;
  const saved = monthly && yearly ? savedMonths(amount(monthly), { price: amount(yearly), months: planMonths(yearly) }) : 0;

  return (
    <View style={styles.root}>
      <View style={styles.heading}>
        <AppText style={styles.eyebrow} color="rgba(255,255,255,0.45)">{t.plans.tab_pro}</AppText>
        <Headline first={t.plans.pro_headline} accent={t.plans.pro_headline_accent} />
        <AppText variant="body14" color={plan.soft}>{t.plans.pro_sub}</AppText>
      </View>

      {plans === null ? <ActivityIndicator color={plan.lime} /> : null}
      {plans?.length === 0 ? <AppText variant="body14" color={plan.soft}>{t.plans.load_error}</AppText> : null}
      <View style={styles.options}>
        {saved > 0 ? (
          <View style={styles.saving}>
            <AppText variant="body13SemiBold" color={plan.background}>{i18n(t.plans.save, { n: saved })}</AppText>
          </View>
        ) : null}
        {options.map((p) => {
          const months = planMonths(p);
          const on = p.id === selected?.id;
          const store = prices?.get(p.id);
          return (
            <Pressable
              key={p.id}
              accessibilityRole="radio"
              accessibilityState={{ selected: on }}
              onPress={() => { hapticSelect(); onSelect(p.id); }}
              style={[styles.option, on && styles.optionOn]}
            >
              <View style={[styles.radio, on && styles.radioOn]}>
                {on ? <Ionicons name="checkmark" size={14} color={plan.background} /> : null}
              </View>
              <View style={styles.flex}>
                <AppText variant="body16SemiBold" color={plan.text}>{months > 1 ? t.plans.yearly : t.plans.monthly}</AppText>
                <AppText variant="body13" color={plan.soft}>{months > 1 ? i18n(t.plans.yearly_sub, { price: store?.perMonth ?? formatUsd(amount(p) / months) }) : t.plans.monthly_sub}</AppText>
              </View>
              <View style={styles.optionPrice}>
                <AppText style={styles.amount} color={plan.text}>{store?.price ?? formatUsd(amount(p))}</AppText>
                <AppText variant="body13" color={plan.soft}>{months > 1 ? t.plans.per_year : t.plans.per_month}</AppText>
              </View>
            </Pressable>
          );
        })}
      </View>

      {onCoaching ? <CoachingCard onPress={onCoaching} /> : null}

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
  root: { paddingHorizontal: plan.padding, gap: 22 },
  heading: { gap: 10 },
  eyebrow: { fontFamily: plan.display, fontSize: 10, lineHeight: 14, letterSpacing: 3, textTransform: 'uppercase' },
  options: { gap: 10 },
  option: { flexDirection: 'row', alignItems: 'center', gap: 12, borderWidth: 1, borderColor: plan.line, padding: 16 },
  optionOn: { borderColor: plan.lime, backgroundColor: 'rgba(193,237,0,0.06)' },
  optionPrice: { flexDirection: 'row', alignItems: 'baseline', gap: 2 },
  radio: { width: 22, height: 22, borderRadius: 11, borderWidth: 2, borderColor: 'rgba(255,255,255,0.3)', alignItems: 'center', justifyContent: 'center' },
  radioOn: { backgroundColor: plan.lime, borderColor: plan.lime },
  saving: { alignSelf: 'flex-start', backgroundColor: plan.lime, paddingHorizontal: 10, paddingVertical: 4 },
  amount: { fontFamily: plan.display, fontSize: 20, lineHeight: 26, letterSpacing: -0.4 },
  row: { flexDirection: 'row', alignItems: 'center', minHeight: 42 },
  line: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: plan.line },
  cell: { width: 82 },
  cellIcon: { alignSelf: 'center' },
});
