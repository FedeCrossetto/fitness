import { supabase } from '@/lib/supabase';

export type DeleteClientResult =
  | { ok: true }
  | { ok: false; message: string };

const MESSAGES: Record<string, string> = {
  not_authenticated: 'Sesión expirada. Volvé a iniciar sesión.',
  forbidden: 'No tenés permiso para eliminar este cliente.',
  client_not_found: 'Cliente no encontrado.',
  cannot_delete_non_client: 'Solo se pueden eliminar cuentas de alumnos.',
  cancel_failed: 'No pudimos cancelar su suscripción en Mercado Pago, así que no lo eliminamos. Probá de nuevo en un rato.',
};

/** Elimina a un alumno con todos sus datos y corta la suscripción que esté pagando. */
export async function deleteClientAccount(clientId: string): Promise<DeleteClientResult> {
  const { data, error } = await supabase.functions.invoke<{ ok?: boolean }>('delete-account', { body: { user_id: clientId } });
  if (!error && data?.ok) return { ok: true };
  const body = (await (error as { context?: Response } | null)?.context?.clone().json().catch(() => null)) as { error?: string } | null;
  return { ok: false, message: MESSAGES[body?.error ?? ''] ?? 'No se pudo eliminar el cliente. Intentá de nuevo.' };
}
