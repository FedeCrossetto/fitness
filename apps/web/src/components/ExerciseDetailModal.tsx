import { useState } from 'react';
import { getExercise3dModel, EQUIPMENT_LABELS, equipmentKind, exerciseVideo } from '@reset-fitness/shared';
import type { ExerciseRow } from '@reset-fitness/shared/types/database';
import { Exercise3DView } from '@/components/Exercise3DView';
import { ExerciseVideoPlayer } from '@/components/ExerciseVideoPlayer';
import { DumbbellIcon } from '@/components/icons';
import { useTranslation } from '@/hooks/useTranslation';
import { localizedExercise } from '@/lib/exerciseI18n';

const L: Record<'es' | 'en', Record<'detail' | 'equipment' | 'muscle' | 'type' | 'instructions' | 'noInstr' | 'edit' | 'close', string> & { types: Record<string, string> }> = {
  es: { detail: 'Detalle del ejercicio', equipment: 'Equipo:', muscle: 'Grupo muscular principal:', type: 'Tipo de ejercicio:', instructions: 'Instrucciones', noInstr: 'Este ejercicio no tiene instrucciones cargadas.', edit: 'Editar ejercicio', close: 'Cerrar', types: { fuerza: 'Fuerza', cardio: 'Cardio', movilidad: 'Movilidad' } },
  en: { detail: 'Exercise Details', equipment: 'Equipment:', muscle: 'Primary Muscle Group:', type: 'Exercise Type:', instructions: 'Instructions', noInstr: 'This exercise has no instructions yet.', edit: 'Edit exercise', close: 'Close', types: { fuerza: 'Strength', cardio: 'Cardio', movilidad: 'Mobility' } },
};

/** Detalle de un ejercicio — mismo layout que app.hevycoach.com:
 * panel izquierdo (imagen + equipo/músculo/tipo) y panel derecho
 * (video del entrenador + instrucciones numeradas). Bilingüe: elige el idioma según la
 * configuración del coach. Reutilizado desde la Librería y el editor de rutina. */
export function ExerciseDetailModal({
  exercise,
  onClose,
  onEdit,
}: {
  exercise: ExerciseRow;
  onClose: () => void;
  onEdit?: () => void;
}): React.JSX.Element {
  const { language } = useTranslation();
  const t = L[language] ?? L.es;
  const loc = localizedExercise(exercise, language);
  const [failed3d, setFailed3d] = useState(false);
  const model3d = failed3d ? null : getExercise3dModel(exercise.metadata);
  const equipment = EQUIPMENT_LABELS[equipmentKind(exercise.equipment, exercise.name)][language];
  const primaryMuscle = loc.muscle;
  const exerciseType = t.types[exercise.exercise_type ?? ''] ?? t.types.fuerza;
  const video = exerciseVideo(exercise.video_url);
  const steps = loc.instructions;

  return (
    <div className="invite-qr-backdrop" onClick={onClose}>
      <div className="exdetail-modal" onClick={(e) => e.stopPropagation()}>
        <div className="exdetail-left">
          <h2 className="exdetail-title">{loc.name}</h2>
          {(model3d || !video) && <div className="exdetail-img">
            {model3d ? (
              <Exercise3DView model={model3d} title={loc.name} onError={() => setFailed3d(true)} />
            ) : exercise.image_url ? (
              <img src={exercise.image_url} alt={loc.name} />
            ) : (
              <DumbbellIcon size={48} />
            )}
          </div>}
          <div className="exdetail-meta">
            <div><span className="k">{t.equipment} </span><span className="v">{equipment}</span></div>
            <div><span className="k">{t.muscle}</span></div>
            <div className="v" style={{ marginBottom: 8 }}>{primaryMuscle}</div>
            <div><span className="k">{t.type}</span></div>
            <div className="v">{exerciseType}</div>
          </div>
        </div>

        <div className="exdetail-right">
          <div className="exdetail-rhead">
            <h3>{t.detail}</h3>
            <button type="button" className="exdetail-close-x" onClick={onClose} aria-label={t.close}>✕</button>
          </div>
          <div className="exdetail-body">
            {video && exercise.video_url && <ExerciseVideoPlayer videoUrl={exercise.video_url} poster={exercise.image_url} title={loc.name} />}
            <div className="exdetail-section-title">{t.instructions}</div>
            {steps.length > 0 ? (
              steps.map((step, i) => (
                <div key={i} className="exdetail-step">
                  <span className="exdetail-step-n">{i + 1}</span>
                  <span className="exdetail-step-t">{step}</span>
                </div>
              ))
            ) : (
              <p className="muted" style={{ margin: '4px 0 20px' }}>{t.noInstr}</p>
            )}
          </div>
        </div>

        <div className="exdetail-foot">
          {onEdit && (
            <button type="button" className="btn secondary" onClick={onEdit}>{t.edit}</button>
          )}
          <button type="button" className="btn primary" onClick={onClose}>{t.close}</button>
        </div>
      </div>
    </div>
  );
}
