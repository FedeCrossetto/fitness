import React, { useEffect, useState } from 'react';
import { Alert, KeyboardAvoidingView, ScrollView, StyleSheet } from 'react-native';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { validateBodyMeasurements, type BodyMeasurementField } from '@reset-fitness/shared';
import { layout, Colors, useThemedStyles } from '../../theme';
import { formatMeasurementValidationError } from '../../lib/bodyMeasurementValidation';
import { todayISO } from '../../lib/dates';
import { needsPro } from '../../lib/freeLimits';
import { hapticSuccess, hapticWarning } from '../../lib/haptics';
import { formatMeasure, measureHistory, MEASURES, measureUnit, parseMeasure, type Measure } from '../../lib/measures';
import { decimal } from '../../lib/number';
import { Button, ListRow, NumberRow, ScreenHeader } from '../../components/common';
import { MeasureFigure } from '../../components/progress';
import { useBodySex } from '../../hooks/useBodySex';
import { useTabBarScrollPadding } from '../../hooks/useTabBarScrollPadding';
import { useIsFree } from '../../stores/accessStore';
import { useAuthStore } from '../../stores/authStore';
import { useTranslation } from '../../stores/i18nStore';
import { useProgressStore } from '../../stores/progressStore';
import { useUiStore } from '../../stores/uiStore';
import type { ProgressStackParamList } from '../../types/navigation';

type Props = NativeStackScreenProps<ProgressStackParamList, 'AddMeasurements'>;

/** Un cambio así de grande suele ser un error de tipeo. */
const WEIGHT_JUMP_KG = 10;
/** Entra con el teclado abierto y deja ver las filas. */
const FIGURE_HEIGHT = 220;

/** Las medidas de hoy. Solo se guarda lo que se escribe; en gris queda el último valor. */
export function AddMeasurementsScreen({ navigation }: Props): React.JSX.Element {
  const styles = useThemedStyles(createStyles);
  const { t, i18n } = useTranslation();
  const paddingBottom = useTabBarScrollPadding();
  const userId = useAuthStore((s) => s.session?.user.id);
  const measurements = useProgressStore((s) => s.measurements);
  const loadMeasurements = useProgressStore((s) => s.loadMeasurements);
  const saveMeasurement = useProgressStore((s) => s.saveMeasurement);
  const free = useIsFree();
  const sex = useBodySex();
  /** La que se está escribiendo: se marca en el cuerpo. */
  const [current, setCurrent] = useState<Measure>('weight_kg');
  const [typed, setTyped] = useState<Partial<Record<Measure, string>>>({});
  const [error, setError] = useState<{ field: BodyMeasurementField; text: string } | null>(null);
  const [saving, setSaving] = useState(false);
  const toast = useUiStore.getState().showToast;

  useEffect(() => { if (userId) void loadMeasurements(userId); }, [userId, loadMeasurements]);

  const today = measurements.find((row) => row.date === todayISO());
  // Gratis se registra el peso; el resto de las medidas, con Pro.
  const measures: readonly Measure[] = free ? ['weight_kg'] : MEASURES;

  const save = async (values: Partial<Record<Measure, number | null>>) => {
    if (!userId) return;
    setSaving(true);
    const ok = await saveMeasurement(userId, values);
    setSaving(false);
    if (!ok) return toast('error', t.progress.measurements_save_error);
    hapticSuccess();
    toast('success', t.progress.measurements_saved);
    navigation.goBack();
  };

  const onSave = () => {
    const values: Partial<Record<Measure, number | null>> = {};
    for (const [measure, text] of Object.entries(typed) as [Measure, string][]) {
      const value = parseMeasure(text);
      if (text.trim() && value === null) {
        setError({ field: measure, text: i18n(t.progress.measurements_enter_valid, { label: t.progress.measure_names[measure] }) });
        return;
      }
      values[measure] = value;
    }
    const validation = validateBodyMeasurements(values);
    if (!validation.ok) {
      setError({ field: validation.field, text: formatMeasurementValidationError(validation, t) });
      return;
    }
    const before = measureHistory(measurements, 'weight_kg')[0]?.value;
    if (values.weight_kg && before && Math.abs(values.weight_kg - before) > WEIGHT_JUMP_KG) {
      hapticWarning();
      Alert.alert(t.progress.weight_jump_q, i18n(t.progress.weight_jump_msg, { a: formatMeasure('weight_kg', before), b: formatMeasure('weight_kg', values.weight_kg) }), [
        { text: t.ui.cancel, style: 'cancel' },
        { text: t.ui.save, onPress: () => void save(values) },
      ]);
      return;
    }
    void save(values);
  };

  return (
    <KeyboardAvoidingView style={styles.flex} behavior="padding">
      <ScreenHeader
        title={t.progress.measures_add}
        right={<Button size="md" label={t.ui.save} loading={saving} disabled={saving || Object.keys(typed).length === 0} onPress={onSave} />}
      />
      {free ? null : <MeasureFigure height={FIGURE_HEIGHT} gender={sex} marks={[current]} />}
      <ScrollView keyboardShouldPersistTaps="handled" keyboardDismissMode="interactive" showsVerticalScrollIndicator={false} contentContainerStyle={[styles.content, { paddingBottom }]}>
        {measures.map((measure, index) => {
          const last = measureHistory(measurements, measure)[0];
          const saved = today?.[measure];
          return (
            <NumberRow
              key={measure}
              label={t.progress.measure_names[measure]}
              unit={measureUnit(measure)}
              value={typed[measure] ?? (saved == null ? '' : decimal(saved))}
              onChangeText={(text) => { setTyped((before) => ({ ...before, [measure]: text })); setError(null); }}
              placeholder={last ? decimal(last.value) : undefined}
              error={error?.field === measure ? error.text : null}
              autoFocus={index === 0}
              onFocus={() => setCurrent(measure)}
            />
          );
        })}
        {free ? <ListRow icon="lock-closed-outline" label={t.progress.more_measures} value="Pro" onPress={() => needsPro('measurements')} /> : null}
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const createStyles = (colors: Colors) => StyleSheet.create({
  flex: { flex: 1, backgroundColor: colors.background },
  content: { paddingHorizontal: layout.screenPadding },
});
