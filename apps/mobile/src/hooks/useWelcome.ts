import { useEffect, useState } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';

const WELCOME_KEY = 'welcome_shown';
const startKey = (userId: string) => `start_choice:${userId}`;

/** La presentación de la app: una sola vez por teléfono. null = todavía leyendo. */
export function useWelcome(): { welcomeDone: boolean | null; markWelcomeDone: () => void } {
  const [welcomeDone, setWelcomeDone] = useState<boolean | null>(null);

  useEffect(() => {
    AsyncStorage.getItem(WELCOME_KEY)
      .then((value) => setWelcomeDone(value === 'true'))
      .catch(() => setWelcomeDone(false));
  }, []);

  const markWelcomeDone = () => {
    setWelcomeDone(true);
    void AsyncStorage.setItem(WELCOME_KEY, 'true').catch(() => undefined);
  };
  return { welcomeDone, markWelcomeDone };
}

export type StartChoice = 'coach' | 'solo';

/**
 * Con coach o sin coach: lo que cada cuenta nueva elige al terminar la segunda presentación.
 * undefined = todavía leyendo · null = no eligió.
 */
export function useStartChoice(userId: string | null): { startChoice: StartChoice | null | undefined; chooseStart: (choice: StartChoice) => void } {
  const [state, setState] = useState<{ userId: string; choice: StartChoice | null } | null>(null);

  useEffect(() => {
    if (!userId) return;
    let live = true;
    AsyncStorage.getItem(startKey(userId))
      .catch(() => null)
      .then((value) => { if (live) setState({ userId, choice: value === 'coach' || value === 'solo' ? value : null }); });
    return () => { live = false; };
  }, [userId]);

  const chooseStart = (choice: StartChoice) => {
    if (!userId) return;
    setState({ userId, choice });
    void AsyncStorage.setItem(startKey(userId), choice).catch(() => undefined);
  };
  return { startChoice: state && state.userId === userId ? state.choice : undefined, chooseStart };
}
