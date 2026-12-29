import React, { useEffect, useState } from 'react';
import { ActivityIndicator, Modal, Pressable, ScrollView, StyleSheet, View, useWindowDimensions } from 'react-native';
import { Image } from 'expo-image';
import { Ionicons } from '@expo/vector-icons';
import { useVideoPlayer, VideoView } from 'expo-video';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { EQUIPMENT_LABELS, canShowExerciseImage, equipmentKind, getExercise3dModel, muscleName } from '@reset-fitness/shared';
import { Colors, layout, radius, spacing, useTheme, useThemedStyles } from '../../theme';
import { supabase } from '../../lib/supabase';
import { localizedExercise } from '../../lib/exerciseI18n';
import { hapticSelect } from '../../lib/haptics';
import { useTranslation } from '../../stores/i18nStore';
import type { ExerciseRow } from '../../types/database';
import { AppText, IconButton } from '../common';
import { Exercise3DView } from './Exercise3DView';
import { ExerciseProgress } from './ExerciseProgress';

type Exercise = Pick<
  ExerciseRow,
  'id' | 'name' | 'image_url' | 'video_url' | 'external_source' | 'target_muscles' | 'secondary_muscles' | 'equipment' | 'instructions' | 'body_part' | 'metadata'
>;

const TABS = ['summary', 'history', 'how'] as const;
type Tab = (typeof TABS)[number];

interface ExerciseDetailProps {
  visible: boolean;
  onClose: () => void;
  exerciseId: string | null;
  /** Lo que hay que hacer en esta rutina: "3 × 10 · 20 kg". */
  subtitle?: string;
  fallback?: Pick<Exercise, 'name' | 'image_url'>;
  initialTab?: Tab;
  onRecordsChanged?: () => void;
}

function LoopingVideo({ uri }: { uri: string }): React.JSX.Element {
  const player = useVideoPlayer(uri, (p) => { p.loop = true; });
  return <VideoView player={player} style={StyleSheet.absoluteFill} contentFit="contain" nativeControls />;
}

/** Ficha de un ejercicio: progreso y récords, historial y cómo se hace. */
export function ExerciseDetail(props: ExerciseDetailProps): React.JSX.Element {
  return (
    <Modal visible={props.visible} animationType="slide" presentationStyle="fullScreen" onRequestClose={props.onClose}>
      {props.visible && props.exerciseId ? <Content {...props} exerciseId={props.exerciseId} /> : null}
    </Modal>
  );
}

function Content({ onClose, exerciseId, subtitle, fallback, initialTab = 'summary', onRecordsChanged }: ExerciseDetailProps & { exerciseId: string }): React.JSX.Element {
  const { colors } = useTheme();
  const { t, language } = useTranslation();
  const styles = useThemedStyles(createStyles);
  const insets = useSafeAreaInsets();
  const { height } = useWindowDimensions();

  const [exercise, setExercise] = useState<Exercise | null>(null);
  const [loading, setLoading] = useState(true);
  const [tab, setTab] = useState<Tab>(initialTab);
  const [failed3d, setFailed3d] = useState(false);
  const [touching, setTouching] = useState(false);

  useEffect(() => {
    let active = true;
    void supabase
      .from('exercises')
      .select('id, name, image_url, video_url, external_source, target_muscles, secondary_muscles, equipment, instructions, body_part, metadata')
      .eq('id', exerciseId)
      .maybeSingle()
      .then(({ data }) => {
        if (!active) return;
        setExercise(data as Exercise | null);
        setLoading(false);
      });
    return () => { active = false; };
  }, [exerciseId]);

  const local = exercise ? localizedExercise(exercise, language) : null;
  const name = local?.name ?? fallback?.name ?? '';
  const image = exercise?.image_url ?? fallback?.image_url ?? null;
  const model = exercise && !failed3d ? getExercise3dModel(exercise.metadata) : null;
  const names = (muscles: string[] | null | undefined) => [...new Set((muscles ?? []).map((muscle) => muscleName(muscle, language)))].join(', ');
  const primary = names(exercise?.target_muscles) || local?.muscle;
  const secondary = names(exercise?.secondary_muscles);
  const labels: Record<Tab, string> = { summary: t.routines.summary, history: t.training.history, how: t.training.how_to };

  return (
    <View style={[styles.screen, { paddingTop: insets.top + spacing.xs }]}>
      <View style={styles.header}>
        <IconButton icon="chevron-back" onPress={onClose} accessibilityLabel={t.ui.back} />
        <AppText variant="body17SemiBold" color={colors.text.primary} align="center" numberOfLines={1} style={styles.grow}>{name}</AppText>
        <View style={styles.spacer} />
      </View>
      <View style={styles.tabs} accessibilityRole="tablist">
        {TABS.map((key) => (
          <Pressable
            key={key}
            accessibilityRole="tab"
            accessibilityState={{ selected: tab === key }}
            onPress={() => { hapticSelect(); setTab(key); }}
            style={[styles.tab, tab === key && styles.tabOn]}
          >
            <AppText variant="body14SemiBold" color={tab === key ? colors.text.primary : colors.text.tertiary}>{labels[key]}</AppText>
          </Pressable>
        ))}
      </View>

      <ScrollView scrollEnabled={!touching} showsVerticalScrollIndicator={false} contentContainerStyle={{ paddingBottom: insets.bottom + spacing.xl }}>
        {/* Se oculta en vez de desmontarse: volver a cargar el modelo al cambiar de pestaña tarda. */}
        <View style={[styles.media, { height: Math.min(360, height * 0.4) }, tab === 'history' && styles.hidden]}>
          {loading ? <ActivityIndicator color={colors.text.secondary} />
            : exercise?.video_url ? <LoopingVideo uri={exercise.video_url} />
              : model ? <Exercise3DView model={model} style={StyleSheet.absoluteFill} onError={() => setFailed3d(true)} onTouch={setTouching} />
                : canShowExerciseImage(image, exercise?.external_source) ? <Image source={{ uri: image! }} style={StyleSheet.absoluteFill} contentFit="contain" autoplay />
                  : <Ionicons name="barbell-outline" size={48} color={colors.text.tertiary} />}
        </View>

        <View style={styles.body}>
          {tab === 'history' ? null : (
            <View style={styles.about}>
              <AppText variant="h2" color={colors.text.primary}>{name}</AppText>
              {subtitle ? <AppText variant="body14Medium" color={colors.text.primary}>{subtitle}</AppText> : null}
              {primary ? <AppText variant="body14" color={colors.text.tertiary}>{t.routines.primary}: {primary}</AppText> : null}
              {secondary ? <AppText variant="body14" color={colors.text.tertiary}>{t.routines.secondary}: {secondary}</AppText> : null}
              {tab === 'how' && exercise ? (
                <AppText variant="body14" color={colors.text.tertiary}>{t.routines.equipment}: {EQUIPMENT_LABELS[equipmentKind(exercise.equipment, exercise.name)][language]}</AppText>
              ) : null}
            </View>
          )}
          {tab === 'how' ? (
            local?.instructions.map((step, index) => (
              <View key={step} style={styles.step}>
                <AppText variant="body16SemiBold" color={colors.text.tertiary} style={styles.stepNumber}>{index + 1}</AppText>
                <AppText variant="body16" color={colors.text.primary} style={styles.grow}>{step.replace(/^Step:\d+\s*/i, '')}</AppText>
              </View>
            ))
          ) : (
            <ExerciseProgress exerciseId={exerciseId} view={tab} onChanged={onRecordsChanged} />
          )}
        </View>
      </ScrollView>
    </View>
  );
}

const createStyles = (colors: Colors) => StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.background },
  grow: { flex: 1, minWidth: 0 },
  header: { flexDirection: 'row', alignItems: 'center', gap: spacing.xs, paddingHorizontal: layout.screenPadding },
  spacer: { width: layout.minHitTarget },
  tabs: { flexDirection: 'row', borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: colors.border.default },
  tab: { flex: 1, minHeight: layout.minHitTarget, alignItems: 'center', justifyContent: 'center', borderBottomWidth: 2, borderBottomColor: 'transparent' },
  tabOn: { borderBottomColor: colors.primary.default },
  media: { alignItems: 'center', justifyContent: 'center', overflow: 'hidden', backgroundColor: colors.surface.elevated },
  hidden: { display: 'none' },
  body: { paddingHorizontal: layout.screenPadding, paddingTop: spacing.md, gap: spacing.md },
  about: { gap: spacing.xxs },
  step: { flexDirection: 'row', gap: spacing.sm },
  stepNumber: { width: 24, borderRadius: radius.sm },
});
