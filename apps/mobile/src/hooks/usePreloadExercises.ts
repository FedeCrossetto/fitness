import { useEffect } from 'react';
import { preloadExercises } from '../services/exerciseDetails';
import { useBodySex } from './useBodySex';

/** Adelanta la descarga de los ejercicios de esta pantalla. `ids` va separado por comas. */
export function usePreloadExercises(ids = ''): void {
  const sex = useBodySex();
  useEffect(() => {
    const list = ids.split(',').filter(Boolean);
    if (list.length > 0) void preloadExercises(list, sex);
  }, [ids, sex]);
}
