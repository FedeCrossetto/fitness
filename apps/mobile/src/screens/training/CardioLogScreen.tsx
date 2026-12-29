import React, { useState } from 'react';
import { KeyboardAvoidingView, ScrollView, StyleSheet, View } from 'react-native';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { CARDIO_SPORTS, cardioSportLabel } from '@reset-fitness/shared';
import { layout, spacing, Colors, useThemedStyles, useTheme } from '../../theme';
import { AppText, Button, Chip, NumberRow, ScreenHeader } from '../../components/common';
import { StravaActivityInfo } from '../../components/health/Strava';
import { useTabBarScrollPadding } from '../../hooks/useTabBarScrollPadding';
import { useAuthStore } from '../../stores/authStore';
import { useTranslation } from '../../stores/i18nStore';
import { useStravaStore } from '../../stores/stravaStore';
import { useTrainingStore } from '../../stores/trainingStore';
import { useUiStore } from '../../stores/uiStore';
import type { TrainingStackParamList } from '../../types/navigation';

type Props = NativeStackScreenProps<TrainingStackParamList, 'CardioLog'>;

/** Cardio que se hizo sin la app: qué fue, cuánto duró y qué distancia. */
export function CardioLogScreen({ navigation, route }: Props): React.JSX.Element {
  const { colors } = useTheme();
  const { t, language } = useTranslation();
  const styles = useThemedStyles(createStyles);
  const paddingBottom = useTabBarScrollPadding();
  const { workout, stravaId, durationMin } = route.params ?? {};

  const userId = useAuthStore((s) => s.session?.user.id);
  const logCardio = useTrainingStore((s) => s.logCardio);
  const stravaActivity = useStravaStore((s) => s.activities.find((a) => a.id === stravaId));

  const [activity, setActivity] = useState(route.params?.activity ?? cardioSportLabel('run'));
  const [distance, setDistance] = useState('');
  const [unit, setUnit] = useState<'km' | 'mi'>('km');
  const [minutes, setMinutes] = useState(durationMin != null ? String(durationMin) : '');
  const [saving, setSaving] = useState(false);

  const minutesNum = parseInt(minutes, 10);
  const valid = minutesNum > 0;

  const onSave = async () => {
    if (!userId || !valid) return;
    setSaving(true);
    const log = await logCardio(userId, {
      activity,
      distance: parseFloat(distance.replace(',', '.')) || 0,
      distanceUnit: unit,
      durationSeconds: minutesNum * 60,
      workout,
    });
    setSaving(false);
    // Sigue en el resumen, para sumar esfuerzo, comentarios o cambiar la fecha.
    if (log) navigation.replace('SessionSummary', { logId: log.id });
    else useUiStore.getState().showToast('error', t.training.cardio_save_error);
  };

  return (
    <KeyboardAvoidingView style={styles.flex} behavior="padding">
      <ScreenHeader
        title={workout?.title ?? t.training.register_cardio}
        right={<Button size="md" label={t.ui.save} loading={saving} disabled={!valid || saving} onPress={() => void onSave()} />}
      />
      <ScrollView keyboardShouldPersistTaps="handled" keyboardDismissMode="interactive" showsVerticalScrollIndicator={false} contentContainerStyle={[styles.content, { paddingBottom }]}>
        {stravaActivity ? (
          <View style={styles.strava}>
            <AppText variant="body13SemiBold" color={colors.text.secondary}>{t.strava.reference}</AppText>
            <StravaActivityInfo activity={stravaActivity} />
            <AppText variant="body12" color={colors.text.tertiary}>{t.strava.reference_hint}</AppText>
          </View>
        ) : null}
        <View style={styles.sports}>
          {/* La actividad se guarda en español; acá se muestra en el idioma elegido. */}
          {CARDIO_SPORTS.map((sport) => (
            <Chip key={sport} label={cardioSportLabel(sport, language)} active={activity === cardioSportLabel(sport)} onPress={() => setActivity(cardioSportLabel(sport))} />
          ))}
        </View>
        <NumberRow label={t.training.duration} unit="min" decimals={false} value={minutes} onChangeText={setMinutes} autoFocus={durationMin == null} />
        <NumberRow label={t.training.distance} unit={unit} value={distance} onChangeText={setDistance} onUnitPress={() => setUnit(unit === 'km' ? 'mi' : 'km')} />
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const createStyles = (colors: Colors) => StyleSheet.create({
  flex: { flex: 1, backgroundColor: colors.background },
  content: { paddingHorizontal: layout.screenPadding },
  strava: { gap: spacing.xs, marginBottom: spacing.lg },
  sports: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.xs, marginBottom: spacing.md },
});
