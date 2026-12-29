import React, { useCallback, useMemo, useState } from 'react';
import { FlatList, Platform, Pressable, RefreshControl, StyleSheet, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useFocusEffect } from '@react-navigation/native';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import type { PersonalRecord } from '@reset-fitness/shared';
import { Colors, layout, radius, spacing, useTheme, useThemedStyles } from '../../theme';
import { formatShortDate, toISODate, todayISO } from '../../lib/dates';
import { DateTimePicker } from '../../lib/datePicker';
import { hapticSuccess } from '../../lib/haptics';
import { AppText, BottomSheet, Button, CardSkeleton, EmptyState, ErrorState, IconButton, Input } from '../../components/common';
import { ExerciseIcon } from '../../components/training/ExerciseIcon';
import { ExercisePreviewSheet } from '../../components/training/ExercisePreviewSheet';
import { formatKg } from '../../components/training/ExerciseProgress';
import { ExerciseSearchSheet } from '../../components/training/ExerciseSearchSheet';
import { addManualRecord, fetchPersonalRecords } from '../../services/records';
import { useTabBarScrollPadding } from '../../hooks/useTabBarScrollPadding';
import { useAuthStore } from '../../stores/authStore';
import { useTranslation } from '../../stores/i18nStore';
import { useUiStore } from '../../stores/uiStore';
import type { ProgressStackParamList } from '../../types/navigation';

type Props = NativeStackScreenProps<ProgressStackParamList, 'Records'>;

const normalize = (text: string): string => text.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();

export function RecordsScreen({ navigation }: Props): React.JSX.Element {
  const { colors } = useTheme();
  const { t, language } = useTranslation();
  const styles = useThemedStyles(createStyles);
  const insets = useSafeAreaInsets();
  const scrollBottom = useTabBarScrollPadding();
  const userId = useAuthStore((s) => s.session?.user.id);

  const [records, setRecords] = useState<PersonalRecord[] | null>(null);
  const [failed, setFailed] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [query, setQuery] = useState('');
  const [picking, setPicking] = useState(false);
  const [adding, setAdding] = useState<{ id: string; name: string } | null>(null);
  const [selected, setSelected] = useState<PersonalRecord | null>(null);

  const nameOf = useCallback((r: PersonalRecord) => (language === 'en' ? r.name_en : r.name_es) || r.name, [language]);

  const load = useCallback(async () => {
    if (!userId) return;
    const data = await fetchPersonalRecords(userId);
    setFailed(data === null);
    if (data) setRecords(data);
  }, [userId]);

  useFocusEffect(useCallback(() => { void load(); }, [load]));

  const rows = useMemo(() => {
    const words = normalize(query).split(/\s+/).filter(Boolean);
    return (records ?? [])
      .filter((r) => { const name = normalize(nameOf(r)); return words.every((word) => name.includes(word)); })
      .sort((a, b) => b.weight_on.localeCompare(a.weight_on) || nameOf(a).localeCompare(nameOf(b)));
  }, [records, query, nameOf]);

  return (
    <View style={[styles.flex, { paddingTop: insets.top + spacing.xs }]}>
      <View style={styles.header}>
        <IconButton icon="chevron-back" onPress={() => navigation.goBack()} accessibilityLabel={t.training.go_back} />
        <AppText variant="h2" color={colors.text.primary} style={styles.flexText} numberOfLines={1}>{t.progress.records_title}</AppText>
        <IconButton icon="add" onPress={() => setPicking(true)} accessibilityLabel={t.progress.records_add} />
      </View>

      <FlatList
        data={rows}
        keyExtractor={(item) => item.exercise_id}
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={{ paddingHorizontal: layout.screenPadding, paddingBottom: scrollBottom, flexGrow: 1 }}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            tintColor={colors.primary.default}
            onRefresh={() => { setRefreshing(true); void load().finally(() => setRefreshing(false)); }}
          />
        }
        ListHeaderComponent={records && records.length > 5 ? (
          <Input placeholder={t.progress.records_search} icon="search-outline" value={query} onChangeText={setQuery} containerStyle={styles.search} />
        ) : null}
        ListEmptyComponent={
          failed ? <ErrorState message={t.training.load_error} onRetry={() => void load()} />
          : records === null ? <View><CardSkeleton /><CardSkeleton /></View>
          : records.length > 0 ? <AppText variant="body14" color={colors.text.tertiary} align="center">{t.training.search_exercise_empty}</AppText>
          : <EmptyState pillar="progress" hideIllustration title={t.progress.records_empty} message={t.progress.records_empty_msg} actionLabel={t.progress.records_add} onAction={() => setPicking(true)} />
        }
        renderItem={({ item }) => (
          <Pressable accessibilityRole="button" onPress={() => setSelected(item)} style={({ pressed }) => [styles.row, pressed && styles.pressed]}>
            <ExerciseIcon size={48} shape="circle" imageUrl={item.image_url} />
            <View style={styles.flexText}>
              <AppText variant="body14SemiBold" color={colors.text.primary} numberOfLines={2}>{nameOf(item)}</AppText>
              <AppText variant="body12" color={colors.text.tertiary}>1RM {formatKg(item.one_rm)} · {formatShortDate(item.weight_on)}</AppText>
            </View>
            <View style={styles.value}>
              <AppText variant="body16SemiBold" color={colors.text.primary}>{formatKg(item.weight_kg)}</AppText>
              <AppText variant="body12" color={colors.text.tertiary}>× {item.weight_reps}</AppText>
            </View>
          </Pressable>
        )}
      />

      <ExerciseSearchSheet
        visible={picking}
        title={t.progress.records_pick}
        onClose={() => setPicking(false)}
        onPick={(exercise) => {
          setPicking(false);
          // iOS no presenta un modal mientras otro se está cerrando.
          setTimeout(() => setAdding({ id: exercise.id, name: exercise.name }), 350);
        }}
      />
      <AddRecordSheet exercise={adding} userId={userId} onClose={() => setAdding(null)} onSaved={() => { setAdding(null); void load(); }} />
      <ExercisePreviewSheet
        visible={selected !== null}
        onClose={() => setSelected(null)}
        exerciseId={selected?.exercise_id ?? null}
        initialTab="records"
        onRecordsChanged={() => void load()}
        fallback={selected ? { name: nameOf(selected), image_url: selected.image_url } : undefined}
      />
    </View>
  );
}

function AddRecordSheet({ exercise, userId, onClose, onSaved }: {
  exercise: { id: string; name: string } | null;
  userId: string | undefined;
  onClose: () => void;
  onSaved: () => void;
}): React.JSX.Element {
  const { colors, isDark } = useTheme();
  const { t } = useTranslation();
  const styles = useThemedStyles(createStyles);
  const [weight, setWeight] = useState('');
  const [reps, setReps] = useState('1');
  const [date, setDate] = useState(todayISO());
  const [pickingDate, setPickingDate] = useState(false);
  const [saving, setSaving] = useState(false);
  // El toast queda detrás del modal: los errores van adentro.
  const [error, setError] = useState<string | null>(null);

  const save = async () => {
    if (!exercise || !userId || saving) return;
    const kg = Math.round(Number(weight.trim().replace(',', '.')) * 100) / 100;
    const count = Number(reps.trim());
    if (!(kg > 0 && kg <= 1000) || !Number.isInteger(count) || count < 1 || count > 100) {
      setError(t.progress.records_invalid);
      return;
    }
    setSaving(true);
    const ok = await addManualRecord({ user_id: userId, exercise_id: exercise.id, weight_kg: kg, reps: count, achieved_on: date });
    setSaving(false);
    if (!ok) { setError(t.progress.records_error); return; }
    useUiStore.getState().showToast('success', t.progress.records_saved);
    hapticSuccess();
    setWeight('');
    setReps('1');
    setDate(todayISO());
    onSaved();
  };

  return (
    <BottomSheet visible={exercise !== null} onClose={() => { setError(null); onClose(); }} title={t.progress.records_add} subtitle={exercise?.name}>
      <View>
        <View style={styles.fields}>
          <Input label={t.progress.records_weight} value={weight} onChangeText={(value) => { setWeight(value); setError(null); }} keyboardType="decimal-pad" placeholder="0" maxLength={7} autoFocus containerStyle={styles.flexText} />
          <Input label={t.progress.records_reps} value={reps} onChangeText={(value) => { setReps(value); setError(null); }} keyboardType="number-pad" maxLength={3} selectTextOnFocus containerStyle={styles.flexText} />
        </View>
        {DateTimePicker ? (
          <Pressable accessibilityRole="button" onPress={() => setPickingDate((open) => !open)} style={styles.date}>
            <Ionicons name="calendar-outline" size={18} color={colors.text.secondary} />
            <AppText variant="body14Medium" color={colors.text.primary} style={styles.flexText}>{t.progress.records_date}</AppText>
            <AppText variant="body14" color={colors.text.secondary}>{formatShortDate(date)}</AppText>
          </Pressable>
        ) : null}
        {DateTimePicker && pickingDate ? (
          <DateTimePicker
            value={new Date(`${date}T12:00:00`)}
            mode="date"
            display={Platform.OS === 'ios' ? 'spinner' : 'default'}
            maximumDate={new Date()}
            themeVariant={isDark ? 'dark' : 'light'}
            onChange={(event, value) => {
              if (Platform.OS === 'android') setPickingDate(false);
              if (event.type === 'set' && value) setDate(toISODate(value));
            }}
          />
        ) : null}
        {error ? <AppText variant="body13" color={colors.states.error} style={styles.error} accessibilityRole="alert">{error}</AppText> : null}
        <Button label={t.progress.records_save} onPress={() => void save()} loading={saving} disabled={saving || !weight.trim()} fullWidth />
      </View>
    </BottomSheet>
  );
}

const createStyles = (colors: Colors) =>
  StyleSheet.create({
    flex: { flex: 1, backgroundColor: colors.background },
    flexText: { flex: 1 },
    header: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, paddingHorizontal: layout.screenPadding, paddingBottom: spacing.sm },
    search: { marginBottom: spacing.sm },
    row: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, paddingVertical: spacing.sm, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: colors.border.subtle },
    pressed: { opacity: 0.7 },
    value: { alignItems: 'flex-end' },
    fields: { flexDirection: 'row', gap: spacing.sm },
    error: { marginBottom: spacing.sm },
    date: {
      flexDirection: 'row', alignItems: 'center', gap: spacing.sm, minHeight: layout.minHitTarget, marginVertical: spacing.md,
      paddingHorizontal: spacing.md, borderRadius: radius.md, backgroundColor: colors.surface.elevated,
    },
  });
