import { useCallback } from 'react';
import { Alert } from 'react-native';
import { useNavigation, type NavigationProp } from '@react-navigation/native';
import { useTranslation } from '../stores/i18nStore';
import { useTrainingStore } from '../stores/trainingStore';
import type { TrainingStackParamList } from '../types/navigation';

/** Antes de empezar un entrenamiento: si hay otro en curso, pregunta si seguirlo o descartarlo. */
export function useStartGuard(): (begin: () => void) => void {
  const navigation = useNavigation<NavigationProp<TrainingStackParamList>>();
  const { t, i18n } = useTranslation();
  return useCallback((begin) => {
    const { activeSession, activeIntervalSession, activeCardioSession, discardSession, discardIntervalSession, discardCardioSession } = useTrainingStore.getState();
    const title = activeSession?.workoutTitle ?? activeIntervalSession?.workoutTitle ?? activeCardioSession?.state.workoutTitle;
    if (title === undefined) { begin(); return; }
    Alert.alert(t.training.session_in_progress, i18n(t.training.session_in_progress_message, { title }), [
      { text: t.ui.cancel, style: 'cancel' },
      {
        text: t.training.continue_current,
        onPress: () => {
          if (activeSession) navigation.navigate('LiveSession');
          else if (activeIntervalSession) navigation.navigate('IntervalSession', { workoutId: activeIntervalSession.workoutId, workoutTitle: activeIntervalSession.workoutTitle });
          else navigation.navigate('CardioSession');
        },
      },
      {
        text: t.training.discard_and_start,
        style: 'destructive',
        onPress: () => {
          void Promise.all([
            activeSession ? discardSession() : null,
            activeIntervalSession ? discardIntervalSession() : null,
            activeCardioSession ? discardCardioSession() : null,
          ]).then(begin);
        },
      },
    ]);
  }, [navigation, t, i18n]);
}
