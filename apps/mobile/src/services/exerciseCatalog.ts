import { equipmentKind, searchText, type FilterableExercise, type Language } from '@reset-fitness/shared';
import { supabase } from '../lib/supabase';
import { staleWhileRevalidate } from '../lib/cache';
import type { ExerciseRow } from '../types/database';

/** Lo que hace falta de un ejercicio para sumarlo a un entrenamiento. */
export type CatalogExercise = Pick<ExerciseRow, 'id' | 'name' | 'image_url' | 'body_part' | 'target_muscles'> & Pick<Partial<ExerciseRow>, 'secondary_muscles'>;

export type CatalogItem = CatalogExercise & FilterableExercise;

type Row = Pick<ExerciseRow, 'id' | 'name' | 'image_url' | 'body_part' | 'target_muscles' | 'secondary_muscles' | 'equipment'> & { es: string | null; en: string | null };

const PAGE = 1000;
let rows: Row[] = [];

async function fetchRows(): Promise<Row[]> {
  const all: Row[] = [];
  for (let from = 0; ; from += PAGE) {
    const { data, error } = await supabase
      .from('exercises')
      .select('id, name, image_url, body_part, target_muscles, secondary_muscles, equipment, es:metadata->i18n->es->>name, en:metadata->i18n->en->>name')
      .order('id')
      .range(from, from + PAGE - 1);
    if (error) throw error;
    all.push(...(data as unknown as Row[]));
    if (data.length < PAGE) return all;
  }
}

function toItems(list: Row[], language: Language): CatalogItem[] {
  return list
    .map(({ es, en, equipment, ...row }) => ({
      ...row,
      name: (language === 'en' ? en : es) || row.name,
      search: searchText(row.name, es, en),
      equipment: equipmentKind(equipment, row.name),
      muscles: row.target_muscles ?? [],
    }))
    .sort((a, b) => a.name.localeCompare(b.name, language));
}

/**
 * Toda la biblioteca en memoria: así buscar y filtrar es instantáneo y anda sin
 * señal. `onItems` se llama con lo guardado y otra vez si hay novedades.
 */
export async function loadCatalog(language: Language, onItems: (items: CatalogItem[]) => void): Promise<void> {
  if (rows.length > 0) { onItems(toItems(rows, language)); return; }
  await staleWhileRevalidate<Row[]>('training:catalog', fetchRows, (data) => { rows = data; onItems(toItems(data, language)); });
}
