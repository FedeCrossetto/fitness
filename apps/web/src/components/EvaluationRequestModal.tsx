import { whatsappLink } from '@/lib/whatsapp';

export interface EvaluationRequest {
  id: string;
  client_id: string;
  status: string;
  created_at: string;
  full_name: string;
  email: string;
  phone_code: string;
  phone: string;
  country: string | null;
  city: string | null;
  gender: 'male' | 'female' | 'other';
  weight_kg: number | null;
  height_cm: number | null;
  share_body_later: boolean;
  main_goal: string;
  situation: string;
}

const GENDERS = { male: 'Masculino', female: 'Femenino', other: 'Otro' };

/** Lo que respondió alguien al pedir la Mentoría 1 a 1 desde la app. */
export function EvaluationRequestModal({ request, onClose, onMeetingDone, onActivate }: {
  request: EvaluationRequest;
  onClose: () => void;
  /** Ausente si la reunión ya está marcada como hecha. */
  onMeetingDone?: () => void;
  onActivate: () => void;
}): React.JSX.Element {
  const body = [
    request.weight_kg != null ? `${request.weight_kg} kg` : null,
    request.height_cm != null ? `${request.height_cm} cm` : null,
  ].filter(Boolean).join(' · ');
  const phone = `${request.phone_code} ${request.phone}`;
  const facts: [string, React.ReactNode][] = [
    ['Objetivo', request.main_goal],
    ['Situación actual', request.situation],
    ['WhatsApp', <a href={whatsappLink(phone) ?? `tel:${phone}`} target="_blank" rel="noreferrer">{phone}</a>],
    ['Email', <a href={`mailto:${request.email}`}>{request.email}</a>],
    ['Vive en', [request.city, request.country].filter(Boolean).join(', ') || '—'],
    ['Sexo', GENDERS[request.gender] ?? '—'],
    ['Peso y altura', request.share_body_later || !body ? 'Lo cuenta en la llamada' : body],
  ];
  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal" role="dialog" aria-label="Solicitud de Mentoría" onClick={(e) => e.stopPropagation()}>
        <h2 className="page-title" style={{ fontSize: 18, margin: 0 }}>{request.full_name}</h2>
        <p className="muted" style={{ margin: '4px 0 16px', fontSize: 13 }}>
          Pidió la Mentoría 1 a 1 el {new Date(request.created_at).toLocaleDateString('es-AR', { day: 'numeric', month: 'long', year: 'numeric' })}
        </p>
        <dl className="facts">
          {facts.map(([label, value]) => (
            <div key={label}>
              <dt>{label}</dt>
              <dd>{value}</dd>
            </div>
          ))}
        </dl>
        <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 10, marginTop: 20 }}>
          <button type="button" className="btn secondary" onClick={onClose}>Cerrar</button>
          {onMeetingDone ? <button type="button" className="btn secondary" onClick={onMeetingDone}>Reunión hecha</button> : null}
          <button type="button" className="btn primary" onClick={onActivate}>Activar</button>
        </div>
      </div>
    </div>
  );
}
