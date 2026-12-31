import { useCallback, useEffect, useState } from 'react';
import { useIsFocused } from '@react-navigation/native';
import { fetchCommunity, type Community } from '../services/community';
import { useInboxStore } from '../stores/inboxStore';

/** Mi comunidad, siempre al día al volver a la pantalla o cuando llega un mensaje. null si no tengo, undefined mientras carga. */
export function useCommunity(): { community: Community | null | undefined; failed: boolean; reload: () => Promise<void> } {
  const [community, setCommunity] = useState<Community | null | undefined>(undefined);
  const [failed, setFailed] = useState(false);
  const focused = useIsFocused();
  const unread = useInboxStore((s) => s.totalUnread);

  const reload = useCallback(async () => {
    try {
      setCommunity(await fetchCommunity());
      setFailed(false);
    } catch {
      setFailed(true);
    }
  }, []);
  useEffect(() => {
    if (!focused) return;
    // Afuera del efecto, para no dibujar dos veces seguidas.
    const timer = setTimeout(() => void reload(), 0);
    return () => clearTimeout(timer);
  }, [focused, unread, reload]);

  return { community, failed, reload };
}
