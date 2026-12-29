import { useCallback, useState } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { useFocusEffect } from '@react-navigation/native';
import type { SocialPerson } from '@reset-fitness/shared';
import { fetchPeople } from '../services/social';

const DISMISSED = 'reset-fitness:social:dismissed';

/** Personas sugeridas, sin las que se quitaron con la ✕ en este teléfono. */
export function useSuggestions(enabled = true): { people: SocialPerson[] | null; dismiss: (id: string) => void } {
  const [people, setPeople] = useState<SocialPerson[] | null>(null);
  useFocusEffect(useCallback(() => {
    if (!enabled) return;
    let live = true;
    void Promise.all([fetchPeople('suggestions'), AsyncStorage.getItem(DISMISSED)])
      .then(([list, raw]) => {
        const hidden = new Set<string>(raw ? (JSON.parse(raw) as string[]) : []);
        if (live) setPeople(list.filter((person) => !hidden.has(person.id)));
      })
      .catch(() => { if (live) setPeople((prev) => prev ?? []); });
    return () => { live = false; };
  }, [enabled]));

  const dismiss = useCallback((id: string) => {
    setPeople((prev) => prev?.filter((person) => person.id !== id) ?? null);
    void AsyncStorage.getItem(DISMISSED).then((raw) => {
      const ids = raw ? (JSON.parse(raw) as string[]) : [];
      return AsyncStorage.setItem(DISMISSED, JSON.stringify([...ids, id].slice(-200)));
    }).catch(() => undefined);
  }, []);

  return { people, dismiss };
}
