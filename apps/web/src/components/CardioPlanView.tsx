import { useMemo } from 'react';
import {
  CARDIO_KIND_COLOR, cardioKindLabel, cardioProfile, formatCardioDuration, formatCardioTarget,
  type CardioNode, type CardioPlan, type CardioSport,
} from '@reset-fitness/shared';

/** Gráfico de barras de la sesión: ancho = duración, alto = intensidad. */
export function CardioProfile({ plan, height = 56 }: { plan: CardioPlan; height?: number }): React.JSX.Element | null {
  const bars = useMemo(() => cardioProfile(plan), [plan]);
  if (bars.length === 0) return null;
  return (
    <div className="cardio-profile" style={{ height }} aria-hidden>
      {bars.map((b) => (
        <span key={b.key} style={{ flexGrow: b.weight, height: `${b.level * 100}%`, background: CARDIO_KIND_COLOR[b.kind] }} />
      ))}
    </div>
  );
}

/** Lista de pasos de solo lectura, con los ciclos indentados. */
export function CardioStepList({ nodes, sport }: { nodes: CardioNode[]; sport: CardioSport }): React.JSX.Element {
  return (
    <ul className="cardio-list">
      {nodes.map((node) => {
        if (node.type === 'repeat') {
          return (
            <li key={node.id} className="cardio-list-repeat">
              <div className="cardio-list-times">Repetir {node.times}×</div>
              <CardioStepList nodes={node.steps} sport={sport} />
            </li>
          );
        }
        const target = formatCardioTarget(node.target);
        return (
          <li key={node.id} className="cardio-list-step">
            <span className="cardio-dot" style={{ background: CARDIO_KIND_COLOR[node.kind] }} />
            <span className="cardio-list-name">{node.note ?? cardioKindLabel(node.kind, sport)}</span>
            <span className="cardio-list-meta">{[formatCardioDuration(node.duration), target].filter(Boolean).join(' · ')}</span>
          </li>
        );
      })}
    </ul>
  );
}
