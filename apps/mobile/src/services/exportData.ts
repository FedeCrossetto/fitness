import { File, Paths } from 'expo-file-system';
import { requireOptionalNativeModule } from 'expo';
import { toCsv, workoutsCsv, type ExportLog } from '@reset-fitness/shared';
import { todayISO } from '../lib/dates';
import { supabase } from '../lib/supabase';

export type ExportResult = 'ok' | 'empty' | 'rebuild' | 'error';
const PAGE = 500;

async function share(name: string, csv: string): Promise<void> {
  const file = new File(Paths.cache, `reset-fit-${name}-${todayISO()}.csv`);
  if (file.exists) file.delete();
  file.create();
  file.write(csv);
  const { shareAsync } = await import('expo-sharing');
  await shareAsync(file.uri, { mimeType: 'text/csv', UTI: 'public.comma-separated-values-text' });
}

const MEASURES = [
  ['weight_kg', 'Peso (kg)'], ['body_fat_pct', 'Grasa (%)'], ['lean_body_mass_kg', 'Masa magra (kg)'], ['neck_cm', 'Cuello (cm)'], ['shoulder_cm', 'Hombros (cm)'],
  ['chest_cm', 'Pecho (cm)'], ['waist_cm', 'Cintura (cm)'], ['abdomen_cm', 'Abdomen (cm)'], ['hips_cm', 'Cadera (cm)'],
  ['left_bicep_cm', 'Bíceps izq. (cm)'], ['right_bicep_cm', 'Bíceps der. (cm)'], ['left_forearm_cm', 'Antebrazo izq. (cm)'], ['right_forearm_cm', 'Antebrazo der. (cm)'],
  ['left_thigh_cm', 'Muslo izq. (cm)'], ['right_thigh_cm', 'Muslo der. (cm)'], ['left_calf_cm', 'Gemelo izq. (cm)'], ['right_calf_cm', 'Gemelo der. (cm)'],
] as const;

/** Genera el archivo y abre el menú para guardarlo o mandarlo. */
export async function exportData(kind: 'workouts' | 'measures', userId: string): Promise<ExportResult> {
  if (!requireOptionalNativeModule('ExpoSharing')) return 'rebuild';
  try {
    if (kind === 'measures') {
      const { data, error } = await supabase.from('body_measurements').select('*').eq('user_id', userId).order('date');
      if (error) return 'error';
      if (data.length === 0) return 'empty';
      await share('medidas', toCsv([['Fecha', ...MEASURES.map(([, label]) => label)], ...data.map((row) => [row.date, ...MEASURES.map(([key]) => row[key])])]));
      return 'ok';
    }
    const logs: ExportLog[] = [];
    for (let from = 0; ; from += PAGE) {
      const { data, error } = await supabase.from('workout_logs')
        .select('date, workout_name, workout_type, elapsed_seconds, duration_seconds, duration_min, distance, distance_unit, rpe, comments, session_detail')
        .eq('user_id', userId).order('date').order('id').range(from, from + PAGE - 1);
      if (error) return 'error';
      logs.push(...data);
      if (data.length < PAGE) break;
    }
    if (logs.length === 0) return 'empty';
    await share('entrenamientos', workoutsCsv(logs));
    return 'ok';
  } catch {
    return 'error';
  }
}
