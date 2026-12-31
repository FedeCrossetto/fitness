import { useCallback, useEffect, useState } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';

const introKey = (userId: string) => `logo_intro_v2:${userId}`;

/**
 * Tiempo mínimo del logo: cada vez que se abre la app, y la primera vez que entra cada cuenta, la
 * carga espera a que la R termine de dibujarse. Al volver del segundo plano no hace esperar.
 */
export function useLogoIntro(userId: string | null): { intro: boolean; finishIntro: () => void } {
  const [opened, setOpened] = useState(false);
  const [seenBy, setSeenBy] = useState<string | null>(null);

  useEffect(() => {
    if (!userId) return;
    let live = true;
    AsyncStorage.getItem(introKey(userId))
      .catch(() => 'true')
      .then((value) => { if (live && value === 'true') setSeenBy(userId); });
    return () => { live = false; };
  }, [userId]);

  const finishIntro = useCallback(() => {
    setOpened(true);
    if (!userId) return;
    setSeenBy(userId);
    void AsyncStorage.setItem(introKey(userId), 'true').catch(() => undefined);
  }, [userId]);

  return { intro: !opened || (!!userId && seenBy !== userId), finishIntro };
}
