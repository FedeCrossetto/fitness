import { useEffect, useRef, type RefObject } from 'react';
import type { FlatList, ScrollView } from 'react-native';
import { create } from 'zustand';

type Listener = (refresh: boolean) => void;
const listeners = new Map<string, Listener>();

/** Para que el indicador se llegue a ver aunque los datos vuelvan al instante. */
const MIN_VISIBLE_MS = 500;

/**
 * Se está actualizando por un doble toque. No usa el indicador nativo de la lista: en iOS, prendido
 * desde el código mientras la lista sube, deja al terminar un hueco arriba de todo.
 */
export const useTabReloading = create<{ reloading: boolean }>(() => ({ reloading: false }));

/** Avisa a la pantalla principal de una pestaña que volvieron a tocar su botón. */
export function reselectTab(tab: string, refresh: boolean): void {
  listeners.get(tab)?.(refresh);
}

async function reload(run: () => Promise<unknown>): Promise<void> {
  if (useTabReloading.getState().reloading) return;
  useTabReloading.setState({ reloading: true });
  await Promise.allSettled([run(), new Promise((done) => setTimeout(done, MIN_VISIBLE_MS))]);
  useTabReloading.setState({ reloading: false });
}

/** Un toque en la pestaña donde ya se está sube al principio; dos toques, además, actualizan. */
export function useTabReselect(tab: string, scroller: RefObject<FlatList | ScrollView | null>, onReload: () => Promise<unknown>): void {
  const latest = useRef(onReload);
  useEffect(() => { latest.current = onReload; });
  useEffect(() => {
    const listener: Listener = (again) => {
      const list = scroller.current;
      if (list && 'scrollToOffset' in list) list.scrollToOffset({ offset: 0, animated: true });
      else list?.scrollTo({ y: 0, animated: true });
      if (again) void reload(() => latest.current());
    };
    listeners.set(tab, listener);
    return () => { if (listeners.get(tab) === listener) listeners.delete(tab); };
  }, [tab, scroller]);
}
