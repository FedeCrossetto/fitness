import { supabase } from '@/lib/supabase';

const PAGE = 1000;

/** Trae todo el catálogo: PostgREST corta en 1000 filas y con la librería 3D ya estamos cerca. */
export async function fetchExerciseCatalog<T>(columns: string): Promise<T[]> {
  const rows: T[] = [];
  for (let from = 0; ; from += PAGE) {
    const { data, error } = await supabase.from('exercises').select(columns).order('name').order('id').range(from, from + PAGE - 1);
    if (error) return rows;
    rows.push(...(data as unknown as T[]));
    if (data.length < PAGE) return rows;
  }
}
