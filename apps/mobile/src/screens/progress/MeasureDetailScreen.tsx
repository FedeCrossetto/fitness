import React, { useEffect, useState } from 'react';
import { Alert, FlatList, StyleSheet, View } from 'react-native';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { validateBodyMeasurements } from '@reset-fitness/shared';
import { layout, spacing, Colors, useThemedStyles, useTheme } from '../../theme';
import { formatMeasurementValidationError } from '../../lib/bodyMeasurementValidation';
import { addDays, formatDayMonth, todayISO } from '../../lib/dates';
import { FREE_CHART_DAYS, needsPro } from '../../lib/freeLimits';
import { hapticSuccess, hapticWarning } from '../../lib/haptics';
import { formatMeasure, formatMeasureChange, measureHistory, measureUnit, parseMeasure, type MeasureEntry } from '../../lib/measures';
import { decimal } from '../../lib/number';
import { AppText, BottomSheet, Button, IconButton, Input, ListRow, ScreenHeader, SegmentedTabs } from '../../components/common';
import { MeasureChart, MeasureFigure } from '../../components/progress';
import { useBodySex } from '../../hooks/useBodySex';
import { MEASURE_IMAGES } from '../../theme/measureAssets';
import { useTabBarScrollPadding } from '../../hooks/useTabBarScrollPadding';
import { useIsFree } from '../../stores/accessStore';
import { useAuthStore } from '../../stores/authStore';
import { useTranslation } from '../../stores/i18nStore';
import { useProgressStore } from '../../stores/progressStore';
import { useUiStore } from '../../stores/uiStore';
import type { ProgressStackParamList } from '../../types/navigation';

type Props = NativeStackScreenProps<ProgressStackParamList, 'MeasureDetail'>;

const ALL = 2;

/** Una medida a lo largo del tiempo: gráfico, historial y corrección de cada carga. */
export function MeasureDetailScreen({ route }: Props): React.JSX.Element {
  const measure = route.params?.measure ?? 'weight_kg';
  const { colors } = useTheme();
  const styles = useThemedStyles(createStyles);
  const { t, i18n } = useTranslation();
  const paddingBottom = useTabBarScrollPadding();
  const userId = useAuthStore((s) => s.session?.user.id);
  const measurements = useProgressStore((s) => s.measurements);
  const loadMeasurements = useProgressStore((s) => s.loadMeasurements);
  const saveMeasurement = useProgressStore((s) => s.saveMeasurement);
  const free = useIsFree();
  const sex = useBodySex();
  const [picked, setPicked] = useState(1);
  const range = free ? 0 : picked;
  /** Fecha de la carga abierta en la hoja. */
  const [editing, setEditing] = useState<string | null>(null);
  const [text, setText] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => { if (userId) void loadMeasurements(userId); }, [userId, loadMeasurements]);

  const name = t.progress.measure_names[measure];
  const all = measureHistory(measurements, measure);
  const since = range === ALL ? '' : addDays(todayISO(), range === 0 ? -FREE_CHART_DAYS : -92);
  const history = all.filter((entry) => entry.date >= since);
  const exists = all.some((entry) => entry.date === editing);

  const open = (date: string, value: number | undefined) => {
    if (measure !== 'weight_kg' && needsPro('measurements')) return;
    setText(value === undefined ? '' : decimal(value));
    setError(null);
    setEditing(date);
  };
  const store = async (value: number | null) => {
    if (!userId || !editing) return;
    setSaving(true);
    const ok = await saveMeasurement(userId, { date: editing, [measure]: value });
    setSaving(false);
    if (!ok) { setError(t.progress.measurements_save_error); return; }
    hapticSuccess();
    setEditing(null);
    useUiStore.getState().showToast('success', value === null ? t.progress.measure_deleted : t.progress.measurements_saved);
  };
  const onSave = () => {
    const value = parseMeasure(text);
    if (value === null) { setError(i18n(t.progress.measurements_enter_valid, { label: name })); return; }
    const validation = validateBodyMeasurements({ [measure]: value });
    if (!validation.ok) { setError(formatMeasurementValidationError(validation, t)); return; }
    void store(value);
  };
  const onDelete = () => {
    hapticWarning();
    Alert.alert(t.progress.measure_delete_q, undefined, [
      { text: t.ui.cancel, style: 'cancel' },
      { text: t.ui.delete, style: 'destructive', onPress: () => void store(null) },
    ]);
  };

  return (
    <View style={styles.flex}>
      <ScreenHeader title={name} right={<IconButton icon="add" onPress={() => { const today = all.find((entry) => entry.date === todayISO()); open(todayISO(), today?.value); }} accessibilityLabel={t.progress.measures_add} />} />
      <FlatList<MeasureEntry>
        data={history}
        keyExtractor={(entry) => entry.date}
        contentContainerStyle={[styles.content, { paddingBottom }]}
        showsVerticalScrollIndicator={false}
        ListHeaderComponent={
          <View style={styles.head}>
            {all[0] ? (
              <View style={styles.current}>
                <AppText variant="metricLarge" color={colors.text.primary}>{formatMeasure(measure, all[0].value)}</AppText>
                <AppText variant="body14" color={colors.text.tertiary}>{formatDayMonth(all[0].date)}</AppText>
              </View>
            ) : null}
            <SegmentedTabs tabs={t.progress.measure_ranges} activeIndex={range} onChange={(index) => { if (index === 0 || !needsPro('charts')) setPicked(index); }} />
            {history.length > 0 ? <MeasureChart measure={measure} history={history} /> : null}
          </View>
        }
        ListEmptyComponent={<AppText variant="body14" color={colors.text.tertiary} align="center">{t.progress.measure_none}</AppText>}
        renderItem={({ item, index }) => {
          const previous = all[all.indexOf(item) + 1] ?? history[index + 1];
          return (
            <ListRow
              label={formatDayMonth(item.date)}
              sub={previous ? formatMeasureChange(measure, item.value - previous.value) || undefined : undefined}
              value={formatMeasure(measure, item.value)}
              onPress={() => open(item.date, item.value)}
            />
          );
        }}
      />
      <BottomSheet visible={editing !== null} onClose={() => setEditing(null)} title={name} subtitle={editing ? (editing === todayISO() ? t.ui.today : formatDayMonth(editing)) : undefined}>
        {measure in MEASURE_IMAGES[sex] ? <View style={styles.figure}><MeasureFigure height={200} gender={sex} marks={[measure]} /></View> : null}
        <Input
          keyboardType="decimal-pad"
          value={text}
          onChangeText={(next) => { setText(next); setError(null); }}
          placeholder={all[0] ? decimal(all[0].value) : measureUnit(measure)}
          accessibilityLabel={`${name} (${measureUnit(measure)})`}
          maxLength={6}
          autoFocus
          selectTextOnFocus
          error={error}
          containerStyle={styles.input}
        />
        <Button label={t.ui.save} onPress={onSave} loading={saving} disabled={!text.trim()} fullWidth />
        {exists ? <Button label={t.ui.delete} variant="ghost" onPress={onDelete} disabled={saving} fullWidth style={styles.delete} /> : null}
      </BottomSheet>
    </View>
  );
}

const createStyles = (colors: Colors) => StyleSheet.create({
  flex: { flex: 1, backgroundColor: colors.background },
  content: { paddingHorizontal: layout.screenPadding },
  head: { gap: spacing.md, marginBottom: spacing.md },
  current: { alignItems: 'center', gap: 2 },
  figure: { marginBottom: spacing.md },
  input: { marginBottom: spacing.md },
  delete: { marginTop: spacing.xs },
});
