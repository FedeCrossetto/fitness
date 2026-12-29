import React, { memo, useCallback, useEffect, useMemo, useState } from 'react';
import { Modal, Pressable, ScrollView, SectionList, StyleSheet, View, type ViewToken } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import {
  EQUIPMENT_KINDS, EQUIPMENT_LABELS, MUSCLE_FILTERS, filterExercises, muscleName, type EquipmentKind, type MuscleSection,
} from '@reset-fitness/shared';
import { Colors, layout, radius, spacing, useTheme, useThemedStyles } from '../../theme';
import { hapticSelect } from '../../lib/haptics';
import { preloadExercises } from '../../services/exerciseDetails';
import { loadCatalog, type CatalogExercise, type CatalogItem } from '../../services/exerciseCatalog';
import { useAuthStore } from '../../stores/authStore';
import { useTranslation } from '../../stores/i18nStore';
import { useBodySex } from '../../hooks/useBodySex';
import { useTrainingStore } from '../../stores/trainingStore';
import { AppText, BottomSheet, Button, CardSkeleton, Input, ListRow } from '../common';
import { ExerciseDetail } from './ExerciseDetail';
import { ExerciseIcon } from './ExerciseIcon';
import { MuscleThumb } from './MuscleThumb';

const RECENT = 8;
/** Medio segundo a la vista: pasar de largo no cuenta. */
const SEEN = { itemVisiblePercentThreshold: 50, minimumViewTime: 500 };
const SECTIONS: MuscleSection[] = ['upper', 'lower', 'other'];

interface ExercisePickerProps {
  visible: boolean;
  title?: string;
  /** Se eligen varios y se agregan juntos. Si no, tocar uno ya lo elige. */
  multiple?: boolean;
  /** Ejercicios que ya están en la lista: se muestran, pero no se pueden volver a elegir. */
  taken?: string[];
  onClose: () => void;
  onPick: (exercises: CatalogExercise[]) => void;
}

interface RowProps {
  item: CatalogItem;
  selected: boolean;
  taken: boolean;
  onPress: (item: CatalogItem) => void;
  onInfo: (item: CatalogItem) => void;
}

const Row = memo(function Row({ item, selected, taken, onPress, onInfo }: RowProps): React.JSX.Element {
  const { colors } = useTheme();
  const { t, i18n, language } = useTranslation();
  const styles = useThemedStyles(createStyles);
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ selected, disabled: taken }}
      disabled={taken}
      onPress={() => { hapticSelect(); onPress(item); }}
      style={({ pressed }) => [styles.row, selected && styles.rowSelected, taken && styles.taken, pressed && styles.pressed]}
    >
      <ExerciseIcon size={52} shape="circle" imageUrl={item.image_url} bodyPart={item.body_part} targetMuscle={item.muscles[0]} />
      <View style={styles.info}>
        <AppText variant="body16Medium" color={colors.text.primary} numberOfLines={2}>{item.name}</AppText>
        <AppText variant="body13" color={colors.text.tertiary} numberOfLines={1}>
          {taken ? t.routines.already : item.muscles.map((muscle) => muscleName(muscle, language)).join(', ')}
        </AppText>
      </View>
      {selected ? <Ionicons name="checkmark-circle" size={24} color={colors.primary.text} /> : null}
      <Pressable accessibilityRole="button" accessibilityLabel={i18n(t.routines.info, { name: item.name })} hitSlop={10} onPress={() => onInfo(item)} style={styles.infoButton}>
        <Ionicons name="information-circle-outline" size={24} color={colors.text.tertiary} />
      </Pressable>
    </Pressable>
  );
});

/** Biblioteca de ejercicios a pantalla completa: buscar, filtrar por equipo o músculo y elegir. */
export function ExercisePicker({ visible, title, multiple = false, taken, onClose, onPick }: ExercisePickerProps): React.JSX.Element {
  const { colors } = useTheme();
  const { t, i18n, language } = useTranslation();
  const styles = useThemedStyles(createStyles);
  const insets = useSafeAreaInsets();
  const userId = useAuthStore((s) => s.session?.user.id);
  const recentLogs = useTrainingStore((s) => s.recentLogs);
  const loadRecentLogs = useTrainingStore((s) => s.loadRecentLogs);
  const gender = useBodySex();

  const [items, setItems] = useState<CatalogItem[] | null>(null);
  const [failed, setFailed] = useState(false);
  const [query, setQuery] = useState('');
  const [equipment, setEquipment] = useState<EquipmentKind | null>(null);
  const [muscle, setMuscle] = useState<string | null>(null);
  const [filter, setFilter] = useState<'equipment' | 'muscle' | null>(null);
  const [picked, setPicked] = useState<CatalogItem[]>([]);
  const [info, setInfo] = useState<CatalogItem | null>(null);

  const load = useCallback(() => {
    setFailed(false);
    loadCatalog(language, setItems).catch(() => setFailed(true));
  }, [language]);

  useEffect(() => {
    if (!visible) { setQuery(''); setPicked([]); setEquipment(null); setMuscle(null); return; }
    load();
    if (userId && useTrainingStore.getState().recentLogs.length === 0) void loadRecentLogs(userId);
  }, [visible, load, userId, loadRecentLogs]);

  // Al frenar en una parte de la lista, se adelanta la animación de lo que se ve.
  const [seen, setSeen] = useState('');
  const onSeen = useCallback(({ viewableItems }: { viewableItems: ViewToken<CatalogItem>[] }) => {
    setSeen([...new Set(viewableItems.flatMap(({ item, index }) => (index === null ? [] : item.id)))].join(','));
  }, []);
  useEffect(() => {
    if (!visible || !seen) return;
    let live = true;
    void preloadExercises(seen.split(','), gender, () => live);
    return () => { live = false; };
  }, [visible, seen, gender]);

  const sections = useMemo((): { key: string; title: string | null; data: CatalogItem[] }[] => {
    const found = filterExercises(items ?? [], { query, equipment, muscle });
    if (query.trim() || equipment || muscle) return [{ key: 'found', title: null, data: found }];
    const ids = [...new Set(recentLogs.flatMap((log) => log.session_detail?.exercises.map((exercise) => exercise.exerciseId) ?? []))];
    const recent = ids.flatMap((id) => found.find((item) => item.id === id) ?? []).slice(0, RECENT);
    return [
      ...(recent.length > 0 ? [{ key: 'recent', title: t.routines.recent, data: recent }] : []),
      { key: 'all', title: t.routines.all, data: found },
    ];
  }, [items, query, equipment, muscle, recentLogs, t]);
  const count = sections[sections.length - 1]?.data.length ?? 0;

  const press = useCallback((item: CatalogItem) => {
    if (!multiple) { onPick([item]); return; }
    setPicked((list) => (list.some((other) => other.id === item.id) ? list.filter((other) => other.id !== item.id) : [...list, item]));
  }, [multiple, onPick]);

  const filterButton = (kind: 'equipment' | 'muscle', label: string, active: boolean) => (
    <Pressable
      accessibilityRole="button"
      onPress={() => { hapticSelect(); setFilter(kind); }}
      style={({ pressed }) => [styles.filter, active && styles.filterOn, pressed && styles.pressed]}
    >
      <AppText variant="body14Medium" color={active ? colors.primary.onText : colors.text.primary} numberOfLines={1}>{label}</AppText>
    </Pressable>
  );

  return (
    <Modal visible={visible} animationType="slide" presentationStyle="fullScreen" onRequestClose={onClose}>
      <View style={[styles.screen, { paddingTop: insets.top + spacing.xs }]}>
        <View style={styles.header}>
          <Pressable accessibilityRole="button" hitSlop={12} onPress={onClose} style={styles.side}>
            <AppText variant="body16" color={colors.text.primary}>{t.ui.cancel}</AppText>
          </Pressable>
          <AppText variant="body17SemiBold" color={colors.text.primary} numberOfLines={1} align="center" style={styles.info}>{title ?? t.training.add_exercise}</AppText>
          <View style={styles.side} />
        </View>
        <View style={styles.tools}>
          <Input placeholder={t.training.search_exercise_placeholder} value={query} onChangeText={setQuery} icon="search-outline" autoCorrect={false} />
          <View style={styles.filters}>
            {filterButton('equipment', equipment ? EQUIPMENT_LABELS[equipment][language] : t.routines.all_equipment, equipment !== null)}
            {filterButton('muscle', muscle ? muscleName(muscle, language) : t.routines.all_muscles, muscle !== null)}
          </View>
        </View>

        {items === null ? (
          <View style={styles.loading}>
            {failed ? <Button label={t.ui.retry} variant="outline" onPress={load} style={styles.center} /> : <><CardSkeleton /><CardSkeleton /><CardSkeleton /></>}
          </View>
        ) : (
          <SectionList
            sections={sections}
            keyExtractor={(item) => item.id}
            keyboardShouldPersistTaps="handled"
            keyboardDismissMode="on-drag"
            stickySectionHeadersEnabled={false}
            initialNumToRender={12}
            onViewableItemsChanged={onSeen}
            viewabilityConfig={SEEN}
            contentContainerStyle={{ paddingBottom: insets.bottom + (picked.length > 0 ? 96 : spacing.lg) }}
            renderSectionHeader={({ section }) => (section.title
              ? <AppText variant="body14" color={colors.text.tertiary} style={styles.section}>{section.title}</AppText>
              : null)}
            renderItem={({ item }) => (
              <Row item={item} selected={picked.some((other) => other.id === item.id)} taken={taken?.includes(item.id) ?? false} onPress={press} onInfo={setInfo} />
            )}
            ListFooterComponent={count === 0 ? <AppText variant="body14" color={colors.text.tertiary} align="center" style={styles.empty}>{t.training.search_exercise_empty}</AppText> : null}
          />
        )}

        {picked.length > 0 ? (
          <View style={[styles.footer, { paddingBottom: insets.bottom + spacing.sm }]}>
            <Button label={picked.length === 1 ? t.routines.add_one : i18n(t.routines.add_n, { n: picked.length })} onPress={() => onPick(picked)} fullWidth />
          </View>
        ) : null}
      </View>

      <BottomSheet visible={filter === 'equipment'} onClose={() => setFilter(null)} title={t.routines.equipment}>
        <ScrollView style={styles.sheet}>
          <ListRow label={t.routines.all_equipment} checked={equipment === null} onPress={() => { setEquipment(null); setFilter(null); }} />
          {EQUIPMENT_KINDS.map((kind) => (
            <ListRow key={kind} label={EQUIPMENT_LABELS[kind][language]} checked={equipment === kind} onPress={() => { setEquipment(kind); setFilter(null); }} />
          ))}
        </ScrollView>
      </BottomSheet>

      <BottomSheet visible={filter === 'muscle'} onClose={() => setFilter(null)} title={t.routines.muscle}>
        <ScrollView style={styles.sheet} showsVerticalScrollIndicator={false}>
          {SECTIONS.map((section) => (
            <View key={section}>
              <AppText variant="body14" color={colors.text.tertiary} style={styles.group}>{t.routines[section]}</AppText>
              <View style={styles.grid}>
                {MUSCLE_FILTERS.filter((option) => option.section === section).map((option) => {
                  const selected = muscle === option.value;
                  return (
                    <Pressable
                      key={option.value}
                      accessibilityRole="button"
                      accessibilityState={{ selected }}
                      onPress={() => { hapticSelect(); setMuscle(selected ? null : option.value); }}
                      style={({ pressed }) => [styles.cell, pressed && styles.pressed]}
                    >
                      <View style={[styles.ring, selected && styles.ringOn]}><MuscleThumb value={option.value} zone={option.zone} gender={gender} /></View>
                      <AppText variant="body12" color={colors.text.primary} align="center" numberOfLines={2}>{option[language]}</AppText>
                    </Pressable>
                  );
                })}
              </View>
            </View>
          ))}
        </ScrollView>
        <View style={styles.sheetActions}>
          <Button label={t.routines.clear_filters} variant="secondary" size="md" style={styles.grow} onPress={() => setMuscle(null)} />
          <Button label={i18n(t.routines.show_n, { n: count })} size="md" style={styles.grow} onPress={() => setFilter(null)} />
        </View>
      </BottomSheet>

      <ExerciseDetail
        visible={info !== null}
        onClose={() => setInfo(null)}
        exerciseId={info?.id ?? null}
        fallback={info ? { name: info.name, image_url: info.image_url } : undefined}
      />
    </Modal>
  );
}

const createStyles = (colors: Colors) => StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.background },
  header: { flexDirection: 'row', alignItems: 'center', minHeight: layout.minHitTarget, paddingHorizontal: layout.screenPadding },
  side: { minWidth: 72, minHeight: layout.minHitTarget, justifyContent: 'center' },
  tools: { paddingHorizontal: layout.screenPadding, gap: spacing.sm, paddingBottom: spacing.sm },
  filters: { flexDirection: 'row', gap: spacing.sm },
  filter: { flex: 1, minHeight: 40, alignItems: 'center', justifyContent: 'center', paddingHorizontal: spacing.sm, borderRadius: radius.sm, backgroundColor: colors.surface.elevated },
  filterOn: { backgroundColor: colors.primary.default },
  loading: { padding: layout.screenPadding, gap: spacing.sm },
  center: { alignSelf: 'center' },
  section: { paddingHorizontal: layout.screenPadding, paddingTop: spacing.md, paddingBottom: spacing.xs },
  empty: { padding: spacing.xl },
  row: {
    flexDirection: 'row', alignItems: 'center', gap: spacing.sm, minHeight: 72, marginLeft: layout.screenPadding, paddingRight: layout.screenPadding,
    borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: colors.border.default, borderLeftWidth: 3, borderLeftColor: 'transparent',
  },
  rowSelected: { borderLeftColor: colors.primary.text, paddingLeft: spacing.xs },
  taken: { opacity: 0.45 },
  pressed: { opacity: 0.6 },
  info: { flex: 1, minWidth: 0, gap: 2 },
  infoButton: { width: 32, height: layout.minHitTarget, alignItems: 'flex-end', justifyContent: 'center' },
  footer: { position: 'absolute', left: 0, right: 0, bottom: 0, paddingTop: spacing.sm, paddingHorizontal: layout.screenPadding, backgroundColor: colors.background },
  sheet: { maxHeight: 460 },
  group: { marginTop: spacing.sm, marginBottom: spacing.sm },
  grid: { flexDirection: 'row', flexWrap: 'wrap', rowGap: spacing.md },
  cell: { width: '25%', alignItems: 'center', gap: spacing.xs, paddingHorizontal: 2 },
  ring: { padding: 2, borderRadius: radius.pill, borderWidth: 2, borderColor: 'transparent' },
  ringOn: { borderColor: colors.primary.default },
  sheetActions: { flexDirection: 'row', gap: spacing.sm, marginTop: spacing.md },
  grow: { flex: 1, alignSelf: 'auto' },
});
