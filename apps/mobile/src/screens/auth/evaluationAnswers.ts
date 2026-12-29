import { anyClient } from '../../lib/supabase';
import { decimal } from '../../lib/number';
import { matchPhoneCodeForCountry } from './formFields';
import { ONBOARDING_GOALS } from './onboardingConstants';
import type { OnboardingFormData } from './onboardingTypes';

interface Answers {
  country: string | null;
  city: string | null;
  phone_code: string;
  phone: string;
  gender: OnboardingFormData['gender'];
  weight_kg: number | null;
  height_cm: number | null;
  share_body_later: boolean;
  main_goal: string;
}

/** Lo que ya contestó al pedir la Mentoría, con la forma de la encuesta inicial. */
export async function loadEvaluationAnswers(clientId: string): Promise<Partial<OnboardingFormData> | null> {
  const { data } = await anyClient
    .from('evaluation_requests')
    .select('country, city, phone_code, phone, gender, weight_kg, height_cm, share_body_later, main_goal')
    .eq('client_id', clientId)
    .order('created_at', { ascending: false })
    .limit(1)
    .maybeSingle();
  if (!data) return null;
  const row = data as Answers;
  const match = matchPhoneCodeForCountry(row.country ?? '');
  return {
    country: row.country ?? '',
    city: row.city ?? '',
    phoneCode: row.phone_code,
    // Sin el país exacto del código, el campo lo resuelve por el número.
    phoneCountryCca2: match?.phoneCode === row.phone_code ? match.phoneCountryCca2 : '',
    phone: row.phone,
    gender: row.gender,
    shareBodyLater: row.share_body_later,
    weightKg: row.weight_kg == null ? '' : decimal(row.weight_kg),
    heightCm: row.height_cm == null ? '' : decimal(row.height_cm),
    goals: ONBOARDING_GOALS.filter((goal) => goal === row.main_goal),
  };
}
