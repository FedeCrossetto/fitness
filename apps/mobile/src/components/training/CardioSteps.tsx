import React, { useMemo, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import {
  CARDIO_KIND_COLOR,
  cardioKindLabel,
  cardioProfile,
  formatCardioDuration,
  formatCardioTarget,
  formatCardioTime,
  type CardioNode,
  type CardioPlan,
  type CardioSessionResult,
  type CardioSport,
} from '@reset-fitness/shared';
import { AppText, Card } from '../common';
import { Colors, radius, spacing, useTheme, useThemedStyles } from '../../theme';
import { useTranslation } from '../../stores/i18nStore';

/** Perfil de la sesión: ancho = duración, alto = intensidad. */
export function CardioProfileBars({ plan, height = 64 }: { plan: CardioPlan; height?: number }): React.JSX.Element | null {
  const bars = useMemo(() => cardioProfile(plan), [plan]);
  if (bars.length === 0) return null;
  // Con muchos pasos, un espacio fijo entre barras se comería el ancho.
  const gap = bars.length > 60 ? 0 : bars.length > 30 ? 1 : 2;
  return (
    <View style={{ height, flexDirection: 'row', alignItems: 'flex-end', gap }} accessible={false}>
      {bars.map((b) => (
        <View
          key={b.key}
          style={{ flex: b.weight, height: `${b.level * 100}%`, backgroundColor: CARDIO_KIND_COLOR[b.kind], borderTopLeftRadius: 2, borderTopRightRadius: 2 }}
        />
      ))}
    </View>
  );
}

/** Pasos de la sesión con los ciclos de repeticiones agrupados y anidados. */
export function CardioPlanSteps({ nodes, sport }: { nodes: CardioNode[]; sport: CardioSport }): React.JSX.Element {
  const { colors } = useTheme();
  const { t, i18n, language } = useTranslation();
  const styles = useThemedStyles(createStyles);
  return (
    <View style={styles.nodes}>
      {nodes.map((node) => {
        if (node.type === 'repeat') {
          return (
            <View key={node.id} style={styles.repeat}>
              <View style={styles.repeatHead}>
                <Ionicons name="repeat" size={16} color={colors.text.primary} />
                <AppText variant="body13SemiBold" color={colors.text.primary}>
                  {i18n(t.cardio.repeat, { n: node.times })}
                </AppText>
              </View>
              <CardioPlanSteps nodes={node.steps} sport={sport} />
            </View>
          );
        }
        const target = formatCardioTarget(node.target, language);
        return (
          <View key={node.id} style={styles.step}>
            <View style={[styles.stepBar, { backgroundColor: CARDIO_KIND_COLOR[node.kind] }]} />
            <View style={styles.stepInfo}>
              <AppText variant="body14SemiBold" color={colors.text.primary}>
                {cardioKindLabel(node.kind, sport, language)}
              </AppText>
              {node.note ? <AppText variant="body13" color={colors.text.secondary}>{node.note}</AppText> : null}
            </View>
            <View style={styles.stepMeta}>
              <AppText variant="body14SemiBold" color={colors.text.primary}>{formatCardioDuration(node.duration, language)}</AppText>
              {target ? <AppText variant="body12" color={colors.text.secondary}>{target}</AppText> : null}
            </View>
          </View>
        );
      })}
    </View>
  );
}

const COLLAPSED = 6;

/** Lo hecho en cada paso, contra lo pedido. */
export function CardioResultCard({ result }: { result: CardioSessionResult }): React.JSX.Element {
  const { colors } = useTheme();
  const { t, i18n, language } = useTranslation();
  const styles = useThemedStyles(createStyles);
  const [expanded, setExpanded] = useState(false);
  const steps = expanded ? result.steps : result.steps.slice(0, COLLAPSED);
  return (
    <Card>
      <AppText variant="body14SemiBold" color={colors.text.primary} style={styles.resultTitle}>
        {i18n(t.cardio.result_steps, { done: result.completedSteps, total: result.totalSteps })}
      </AppText>
      {steps.map((s, i) => (
        <View key={i} style={styles.resultRow}>
          <View style={[styles.dot, { backgroundColor: CARDIO_KIND_COLOR[s.kind] }]} />
          <View style={styles.stepInfo}>
            <AppText variant="body13Medium" color={colors.text.primary}>
              {s.note ?? cardioKindLabel(s.kind, result.sport, language)}
              {s.reps.length > 0 ? `  ${s.reps.map((r) => `${r.current}/${r.total}`).join(' · ')}` : ''}
            </AppText>
            <AppText variant="body12" color={colors.text.tertiary}>
              {[formatCardioDuration(s.duration, language), formatCardioTarget(s.target, language)].filter(Boolean).join(' · ')}
            </AppText>
          </View>
          <AppText variant="body13SemiBold" color={s.seconds != null ? colors.text.primary : colors.text.tertiary}>
            {s.seconds != null ? formatCardioTime(s.seconds) : t.cardio.not_done}
          </AppText>
        </View>
      ))}
      {result.steps.length > COLLAPSED ? (
        <Pressable accessibilityRole="button" onPress={() => setExpanded((v) => !v)} style={styles.more} hitSlop={8}>
          <AppText variant="body13SemiBold" color={colors.primary.default}>
            {expanded ? t.cardio.see_less : i18n(t.cardio.see_all, { n: result.steps.length })}
          </AppText>
        </Pressable>
      ) : null}
    </Card>
  );
}

const createStyles = (colors: Colors) => StyleSheet.create({
  nodes: { gap: spacing.xs },
  step: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    backgroundColor: colors.surface.base,
    borderRadius: radius.md,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.border.subtle,
    paddingVertical: spacing.sm,
    paddingHorizontal: spacing.sm,
  },
  stepBar: { width: 4, alignSelf: 'stretch', borderRadius: 2 },
  stepInfo: { flex: 1, gap: 1 },
  stepMeta: { alignItems: 'flex-end', gap: 1, maxWidth: '50%' },
  repeat: {
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.border.strong,
    backgroundColor: colors.surface.elevated,
    padding: spacing.xs,
    gap: spacing.xs,
  },
  repeatHead: { flexDirection: 'row', alignItems: 'center', gap: spacing.xs, paddingHorizontal: spacing.xs, paddingTop: spacing.xxs },
  resultTitle: { marginBottom: spacing.xs },
  resultRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, paddingVertical: spacing.xs },
  dot: { width: 8, height: 8, borderRadius: 4 },
  more: { paddingTop: spacing.sm },
});
