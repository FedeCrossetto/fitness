import { useCallback, useRef, useState } from 'react';
import { useFocusEffect } from '@react-navigation/native';
import type { FeedWorkout } from '@reset-fitness/shared';
import { fetchFeed, setLiked, type FeedScope } from '../services/social';

const PAGE = 10;
const MAX_REFRESH = 30;

export interface WorkoutFeed {
  items: FeedWorkout[] | null;
  failed: boolean;
  loadingMore: boolean;
  refresh: () => Promise<void>;
  loadMore: () => void;
  toggleLike: (item: FeedWorkout) => void;
}

/** Entrenamientos por páginas. Al volver a la pantalla se actualizan los que ya estaban a la vista. */
export function useWorkoutFeed(scope: FeedScope, userId?: string, enabled = true): WorkoutFeed {
  const key = `${scope}:${userId ?? ''}`;
  const [state, setState] = useState<{ key: string; items: FeedWorkout[] | null; failed: boolean }>({ key, items: null, failed: false });
  const [loadingMore, setLoadingMore] = useState(false);
  const current = useRef({ key, items: null as FeedWorkout[] | null, done: false, busy: false });
  if (current.current.key !== key) current.current = { key, items: null, done: false, busy: false };

  const put = useCallback((items: FeedWorkout[] | null, failed = false) => {
    current.current.items = items;
    setState({ key: current.current.key, items, failed });
  }, []);

  const refresh = useCallback(async () => {
    const run = current.current;
    const limit = Math.min(Math.max(run.items?.length ?? 0, PAGE), MAX_REFRESH);
    try {
      const fresh = await fetchFeed(scope, { userId, limit });
      if (current.current !== run) return;
      const ids = new Set(fresh.map((item) => item.id));
      const last = fresh.at(-1);
      const tail = fresh.length < limit || !last ? [] : (run.items ?? []).slice(limit).filter((item) => !ids.has(item.id) && item.at <= last.at);
      if (tail.length === 0) run.done = fresh.length < limit;
      put([...fresh, ...tail]);
    } catch {
      if (current.current === run) put(run.items, true);
    }
  }, [scope, userId, put]);

  useFocusEffect(useCallback(() => { if (enabled) void refresh(); }, [enabled, refresh]));

  const loadMore = useCallback(() => {
    const run = current.current;
    const last = run.items?.at(-1);
    if (!last || run.done || run.busy) return;
    run.busy = true;
    setLoadingMore(true);
    void fetchFeed(scope, { userId, before: last, limit: PAGE })
      .then((page) => {
        if (current.current !== run) return;
        run.done = page.length < PAGE;
        const ids = new Set(run.items!.map((item) => item.id));
        put([...run.items!, ...page.filter((item) => !ids.has(item.id))]);
      })
      .catch(() => undefined)
      .finally(() => { run.busy = false; setLoadingMore(false); });
  }, [scope, userId, put]);

  const toggleLike = useCallback((item: FeedWorkout) => {
    const apply = (liked: boolean) => put((current.current.items ?? []).map((row) => (row.id === item.id && row.liked !== liked ? { ...row, liked, likes: row.likes + (liked ? 1 : -1) } : row)));
    apply(!item.liked);
    void setLiked(item.id, !item.liked).catch(() => apply(item.liked));
  }, [put]);

  const same = state.key === key;
  return { items: same ? state.items : null, failed: same && state.failed, loadingMore, refresh, loadMore, toggleLike };
}
