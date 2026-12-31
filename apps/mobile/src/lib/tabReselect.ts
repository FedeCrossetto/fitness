import { useEffect, useRef, type RefObject } from 'react';
import type { FlatList, ScrollView } from 'react-native';

type Listener = (refresh: boolean) => void;
const listeners = new Map<string, Listener>();

/** Avisa a la pantalla principal de una pestaña que volvieron a tocar su botón. */
export function reselectTab(tab: string, refresh: boolean): void {
  listeners.get(tab)?.(refresh);
}

/** Un toque en la pestaña donde ya se está sube al principio; dos toques, además, actualizan. */
export function useTabReselect(tab: string, scroller: RefObject<FlatList | ScrollView | null>, onRefresh: () => void): void {
  const refresh = useRef(onRefresh);
  useEffect(() => { refresh.current = onRefresh; });
  useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | undefined;
    const listener: Listener = (again) => {
      const list = scroller.current;
      if (list && 'scrollToOffset' in list) list.scrollToOffset({ offset: 0, animated: true });
      else list?.scrollTo({ y: 0, animated: true });
      // Primero termina de subir: el indicador de carga se muestra arriba de todo.
      if (again) {
        clearTimeout(timer);
        timer = setTimeout(() => refresh.current(), 350);
      }
    };
    listeners.set(tab, listener);
    return () => {
      clearTimeout(timer);
      if (listeners.get(tab) === listener) listeners.delete(tab);
    };
  }, [tab, scroller]);
}
