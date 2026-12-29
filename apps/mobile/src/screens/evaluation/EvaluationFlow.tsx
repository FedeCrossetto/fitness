import React, { useState } from 'react';
import { EvaluationFormScreen } from './EvaluationFormScreen';
import { EvaluationScheduleScreen } from './EvaluationScheduleScreen';
import { EvaluationThankYouScreen } from './EvaluationThankYouScreen';

/** Pedir la Mentoría 1 a 1: formulario, agenda y gracias. */
export function EvaluationFlow({ onExit, onFinish }: { onExit: () => void; onFinish: () => void }): React.JSX.Element {
  const [step, setStep] = useState<'form' | 'schedule' | 'thanks'>('form');
  if (step === 'form') return <EvaluationFormScreen onBack={onExit} onSubmitted={() => setStep('schedule')} />;
  if (step === 'schedule') return <EvaluationScheduleScreen onDone={() => setStep('thanks')} />;
  return <EvaluationThankYouScreen onDone={onFinish} />;
}
