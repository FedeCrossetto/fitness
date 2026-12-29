import { supabase } from '../lib/supabase';
import type { ExploreProgramDetail, MyProgram } from '../types/database';

/** El entrenador y los programas que publicó. */
export async function fetchExplore() {
  const { data, error } = await supabase.rpc('explore_programs');
  if (error) throw error;
  return data;
}

/** Qué trae un programa. null = ya no está publicado. */
export async function fetchProgramOffer(id: string): Promise<ExploreProgramDetail | null> {
  const { data, error } = await supabase.rpc('explore_program', { p_program: id });
  if (error) throw error;
  return data;
}

/** Suma un programa gratis a la cuenta. Devuelve si salió bien. */
export async function claimProgram(id: string): Promise<boolean> {
  return !(await supabase.rpc('claim_free_program', { p_program: id })).error;
}

/** Los programas entre los que se puede elegir. Sin conexión, ninguno: se sigue con el actual. */
export async function fetchMyPrograms(): Promise<MyProgram[]> {
  return (await supabase.rpc('my_programs')).data ?? [];
}

export async function followProgram(id: string): Promise<boolean> {
  return !(await supabase.rpc('use_program', { p_program: id })).error;
}
