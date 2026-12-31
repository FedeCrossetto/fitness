import { useCallback, useEffect, useState } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';

const PHONE = 'phone';
const introKey = (who: string) => `logo_intro_v2:${who}`;

/**
 * El logo se dibuja entero la primera vez que se abre la app en el teléfono y la primera vez que
 * entra cada cuenta. Las demás veces no hace esperar: se ve solo lo que dure la carga.
 */
export function useLogoIntro(userId: string | null): { intro: boolean; finishIntro: () => void } {
  const who = userId ?? PHONE;
  const [state, setState] = useState<{ who: string; seen: boolean } | null>(null);

  useEffect(() => {
    let live = true;
    AsyncStorage.getItem(introKey(who))
      .catch(() => 'true')
      .then((value) => { if (live) setState({ who, seen: value === 'true' }); });
    return () => { live = false; };
  }, [who]);

  const finishIntro = useCallback(() => {
    setState({ who, seen: true });
    void AsyncStorage.multiSet([[introKey(PHONE), 'true'], [introKey(who), 'true']]).catch(() => undefined);
  }, [who]);

  return { intro: !(state?.who === who && state.seen), finishIntro };
}
