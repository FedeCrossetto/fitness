import { anyClient, supabase } from '../lib/supabase';
import { fetchSubscription } from './payments';
import { hasDecidedSetup, isHardwareSupported } from './biometrics';
import type { ProfileRow } from '../types/database';

/**
 * Lo que falta completar antes de usar la app: deslinde, consentimiento de imagen, acceso rápido y
 * formulario de consulta. Se resuelve todo junto para que el RootNavigator conozca los pasos desde el
 * principio y pase de uno al otro sin volver a consultar (si no, entre paso y paso se veía la app).
 */
export type ActivationStep = 'waiver' | 'imageConsent' | 'biometric' | 'consultation';

/** Un documento del entrenador para leer y firmar. */
export interface GateDocument {
  title: string;
  body: string;
}

export interface ActivationSteps {
  steps: ActivationStep[];
  waiverConfig: GateDocument | null;
  imageConsentConfig: GateDocument | null;
  consultationFormCode: string | null;
}

async function pendingDocument(
  rpc: 'get_client_waiver_gate' | 'get_client_image_consent_gate',
  defaultTitle: string,
): Promise<GateDocument | null> {
  const { data, error } = await supabase.rpc(rpc);
  if (error) throw error;
  const row = data as { required?: boolean; title?: string; body?: string } | null;
  return row?.required && row.body?.trim() ? { title: row.title ?? defaultTitle, body: row.body } : null;
}

async function pendingConsultationForm({ id, trainer_id: trainerId }: ProfileRow): Promise<string | null> {
  if (!trainerId) return null;
  const { data: config, error } = await anyClient
    .from('consultation_form_configs')
    .select('form_code')
    .eq('trainer_id', trainerId)
    .eq('plan_type', (await fetchSubscription(id))?.plan?.plan_type ?? 'base')
    .maybeSingle();
  if (error) throw error;
  const code = (config as { form_code: string } | null)?.form_code?.trim();
  if (!code) return null;

  const { data: answered, error: answeredError } = await anyClient
    .from('consultation_responses')
    .select('id')
    .eq('client_id', id)
    .eq('trainer_id', trainerId)
    .maybeSingle();
  if (answeredError) throw answeredError;
  return answered ? null : code;
}

/** Acceso rápido (Face ID / huella): se ofrece una sola vez, y solo si el teléfono lo tiene. */
async function shouldOfferBiometrics(userId: string): Promise<boolean> {
  return !(await hasDecidedSetup(userId)) && isHardwareSupported();
}

/** Falla si no se pudo consultar. */
export async function resolveActivationSteps(profile: ProfileRow): Promise<ActivationSteps> {
  // Sin entrenador (gratis o Pro) no hay deslinde, consentimiento ni consulta: son documentos de él.
  const hasCoach = !profile.free_since;
  const [waiverConfig, imageConsentConfig, biometric, consultationFormCode] = await Promise.all([
    hasCoach ? pendingDocument('get_client_waiver_gate', 'Deslinde de Responsabilidad') : null,
    hasCoach ? pendingDocument('get_client_image_consent_gate', 'Consentimiento de uso de imágenes') : null,
    shouldOfferBiometrics(profile.id),
    hasCoach ? pendingConsultationForm(profile) : null,
  ]);

  const steps: ActivationStep[] = [];
  if (waiverConfig) steps.push('waiver');
  if (imageConsentConfig) steps.push('imageConsent');
  if (biometric) steps.push('biometric');
  if (consultationFormCode) steps.push('consultation');
  return { steps, waiverConfig, imageConsentConfig, consultationFormCode };
}
