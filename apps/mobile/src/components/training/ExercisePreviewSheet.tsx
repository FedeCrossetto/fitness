import React, { useEffect, useState } from 'react';
import { ActivityIndicator, Dimensions, ScrollView, StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';
import { Image } from 'expo-image';
import { useVideoPlayer, VideoView } from 'expo-video';
import { canShowExerciseImage, getExercise3dModel } from '@reset-fitness/shared';
import { AppText, BottomSheet, Chip, SegmentedTabs } from '../common';
import { radius, spacing, Colors, useThemedStyles, useTheme } from '../../theme';
import { supabase } from '../../lib/supabase';
import { useTranslation } from '../../stores/i18nStore';
import { localizedExercise } from '../../lib/exerciseI18n';
import { Exercise3DView } from './Exercise3DView';
import { ExerciseProgress } from './ExerciseProgress';
import type { ExerciseRow } from '../../types/database';

type ExerciseDetail = Pick<
  ExerciseRow,
  'id' | 'name' | 'image_url' | 'video_url' | 'external_source' | 'target_muscles' | 'secondary_muscles' | 'equipment' | 'instructions' | 'body_part' | 'metadata'
>;

const WINDOW_HEIGHT = Dimensions.get('window').height;
const TABS = ['how', 'history', 'records'] as const;

interface ExercisePreviewSheetProps {
  visible: boolean;
  onClose: () => void;
  exerciseId: string | null;
  subtitle?: string;
  fallback?: Pick<ExerciseDetail, 'name' | 'image_url'>;
  initialTab?: (typeof TABS)[number];
  onRecordsChanged?: () => void;
}

function LoopingVideo({ uri, style }: { uri: string; style: StyleProp<ViewStyle> }): React.JSX.Element {
  const player = useVideoPlayer(uri, (p) => {
    p.loop = true;
  });
  return <VideoView player={player} style={style} contentFit="contain" nativeControls />;
}

export function ExercisePreviewSheet({
  visible,
  onClose,
  exerciseId,
  subtitle,
  fallback,
  initialTab = 'how',
  onRecordsChanged,
}: ExercisePreviewSheetProps): React.JSX.Element {
  const { colors } = useTheme();
  const { t, language } = useTranslation();
  const styles = useThemedStyles(createStyles);

  const [loading, setLoading] = useState(false);
  const [exercise, setExercise] = useState<ExerciseDetail | null>(null);
  const [tab, setTab] = useState(0);

  useEffect(() => {
    if (visible) setTab(TABS.indexOf(initialTab));
  }, [visible, exerciseId, initialTab]);

  useEffect(() => {
    if (!visible || !exerciseId) {
      setExercise(null);
      return;
    }

    let active = true;
    setLoading(true);

    void (async () => {
      const { data, error } = await supabase
        .from('exercises')
        .select('id, name, image_url, video_url, external_source, target_muscles, secondary_muscles, equipment, instructions, body_part, metadata')
        .eq('id', exerciseId)
        .maybeSingle();

      if (!active) return;

      if (error || !data) {
        setExercise(
          fallback
            ? {
                id: exerciseId,
                name: fallback.name,
                image_url: fallback.image_url ?? null,
                video_url: null,
                external_source: null,
                target_muscles: null,
                secondary_muscles: null,
                equipment: null,
                instructions: null,
                body_part: null,
                metadata: null,
              }
            : null,
        );
      } else {
        setExercise(data as ExerciseDetail);
      }
      setLoading(false);
    })();

    return () => {
      active = false;
    };
  // Deps a propósito en los campos primitivos de `fallback`, no el objeto —
  // si el padre pasa un literal inline, un objeto nuevo en cada render
  // dispararía este fetch en loop aunque el contenido no haya cambiado.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [visible, exerciseId, fallback?.name, fallback?.image_url]);

  const title = (exercise ? localizedExercise(exercise, language).name : null) ?? fallback?.name ?? '';
  const imageUrl = exercise?.image_url ?? fallback?.image_url ?? null;
  const videoUrl = exercise?.video_url ?? null;
  const [failed3dId, setFailed3dId] = useState<string | null>(null);
  const model3d = exercise && exercise.id !== failed3dId ? getExercise3dModel(exercise.metadata) : null;
  const showImage = !videoUrl && !model3d && canShowExerciseImage(imageUrl, exercise?.external_source);
  const loc = exercise ? localizedExercise(exercise, language) : { instructions: [], muscle: null };

  return (
    <BottomSheet visible={visible} onClose={onClose} title={title} subtitle={subtitle}>
      <View style={styles.tabs}>
        <SegmentedTabs tabs={[t.training.how_to, t.training.history, t.training.records]} activeIndex={tab} onChange={setTab} />
      </View>
      {tab > 0 && exerciseId ? (
        <ScrollView style={styles.progress} showsVerticalScrollIndicator={false}>
          <ExerciseProgress exerciseId={exerciseId} view={tab === 1 ? 'history' : 'records'} onChanged={onRecordsChanged} />
        </ScrollView>
      ) : loading ? (
        <View style={styles.center}>
          <ActivityIndicator color={colors.text.secondary} />
        </View>
      ) : (
        <>
        {/* Fuera del ScrollView: si no, girar el modelo competiría con el scroll. */}
        {model3d && exercise ? (
          <Exercise3DView key={exercise.id} model={model3d} style={styles.model} onError={() => setFailed3dId(exercise.id)} />
        ) : null}
        <ScrollView style={[styles.scroll, model3d && styles.scrollWith3d]} showsVerticalScrollIndicator={false}>
          {videoUrl ? (
            <View style={styles.mediaWrap}>
              <LoopingVideo uri={videoUrl} style={styles.media} />
            </View>
          ) : showImage ? (
            <View style={styles.mediaWrap}>
              <Image source={{ uri: imageUrl! }} style={styles.media} contentFit="contain" autoplay />
            </View>
          ) : null}

          {(loc.muscle || exercise?.equipment?.length) ? (
            <View style={styles.section}>
              {loc.muscle ? (
                <>
                  <AppText variant="caps12" color={colors.text.tertiary} style={styles.label}>
                    {t.training.target_muscles}
                  </AppText>
                  <View style={styles.chips}>
                    <Chip label={loc.muscle} />
                  </View>
                </>
              ) : null}
              {exercise?.equipment && exercise.equipment.length > 0 ? (
                <>
                  <AppText variant="caps12" color={colors.text.tertiary} style={styles.label}>
                    {t.training.equipment}
                  </AppText>
                  <View style={styles.chips}>
                    {exercise.equipment.map((item) => (
                      <Chip key={item} label={item} />
                    ))}
                  </View>
                </>
              ) : null}
            </View>
          ) : null}

          {loc.instructions.length > 0 ? (
            <View style={styles.section}>
              <AppText variant="caps12" color={colors.text.tertiary} style={styles.label}>
                {t.training.instructions}
              </AppText>
              {loc.instructions.map((step, index) => (
                <View key={`${index}-${step.slice(0, 16)}`} style={styles.stepRow}>
                  <View style={styles.stepNumber}>
                    <AppText variant="body12SemiBold" color={colors.text.secondary}>
                      {index + 1}
                    </AppText>
                  </View>
                  <AppText variant="body14" color={colors.text.secondary} style={styles.stepText}>
                    {step.replace(/^Step:\d+\s*/i, '')}
                  </AppText>
                </View>
              ))}
            </View>
          ) : null}
        </ScrollView>
        </>
      )}
    </BottomSheet>
  );
}

const createStyles = (colors: Colors) =>
  StyleSheet.create({
    center: { paddingVertical: spacing.xl, alignItems: 'center' },
    scroll: { maxHeight: WINDOW_HEIGHT * 0.6, flexShrink: 1 },
    scrollWith3d: { maxHeight: WINDOW_HEIGHT * 0.2 },
    model: { height: WINDOW_HEIGHT * 0.44, marginBottom: spacing.md },
    tabs: { marginBottom: spacing.md },
    progress: { height: WINDOW_HEIGHT * 0.62 },
    mediaWrap: {
      width: '100%',
      height: 280,
      borderRadius: radius.lg,
      backgroundColor: colors.surface.elevated,
      overflow: 'hidden',
      marginBottom: spacing.md,
    },
    media: {
      width: '100%',
      height: '100%',
    },
    section: {
      marginBottom: spacing.md,
    },
    label: {
      marginBottom: spacing.xs,
    },
    chips: {
      flexDirection: 'row',
      flexWrap: 'wrap',
      gap: spacing.xs,
      marginBottom: spacing.sm,
    },
    stepRow: {
      flexDirection: 'row',
      alignItems: 'flex-start',
      gap: spacing.sm,
      marginBottom: spacing.sm,
    },
    stepNumber: {
      width: 24,
      height: 24,
      borderRadius: radius.pill,
      backgroundColor: colors.surface.elevated,
      alignItems: 'center',
      justifyContent: 'center',
      marginTop: 1,
    },
    stepText: { flex: 1 },
  });
