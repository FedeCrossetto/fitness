import { useEffect, useMemo, useState } from 'react';
import { matchesSearch } from '@reset-fitness/shared';
import type { ProgramRow } from '@reset-fitness/shared/types/database';
import { supabase } from '@/lib/supabase';
import { CheckIcon, SearchIcon } from '@/components/icons';

const WEEKDAYS_SHORT = ['Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb', 'Dom'];

interface PhaseWithDays {
  program_key: string;
  training_days: { day_type: string; day_of_week: number | null }[];
}

/** "6 rutinas · Lun, Mar, Mié · 4 semanas" */
function describeProgram(program: ProgramRow, phases: PhaseWithDays[]): string {
  const own = phases.filter((p) => p.program_key === program.program_key);
  const days = own.flatMap((p) => p.training_days).filter((d) => d.day_type !== 'descanso');
  const weekdays = [...new Set(days.map((d) => d.day_of_week).filter((d): d is number => d != null))].sort((a, b) => a - b);
  return [
    own.length > 1 ? `${own.length} etapas` : '',
    days.length === 0 ? 'Sin rutinas' : `${days.length} rutina${days.length === 1 ? '' : 's'}`,
    weekdays.map((d) => WEEKDAYS_SHORT[d]).join(', '),
    program.duration_weeks ? `${program.duration_weeks} semanas` : '',
  ].filter(Boolean).join(' · ');
}

/** Elige un programa de la biblioteca para asignarlo a un cliente o reemplazar el que tiene. */
export function ProgramPickerModal({
  templates, title, subtitle, warning, confirmLabel, busyLabel, busy, onConfirm, onClose,
}: {
  templates: ProgramRow[];
  title: string;
  subtitle: string;
  warning?: string;
  confirmLabel: string;
  busyLabel: string;
  busy: boolean;
  onConfirm: (program: ProgramRow) => void;
  onClose: () => void;
}): React.JSX.Element {
  const [query, setQuery] = useState('');
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [phases, setPhases] = useState<PhaseWithDays[] | null>(null);

  useEffect(() => {
    let active = true;
    void supabase.from('training_phases')
      .select('program_key, training_days(day_type, day_of_week)')
      .in('program_key', templates.map((t) => t.program_key))
      .then(({ data }) => { if (active) setPhases((data ?? []) as unknown as PhaseWithDays[]); });
    return () => { active = false; };
  }, [templates]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape' && !busy) onClose(); };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [busy, onClose]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return q ? templates.filter((t) => matchesSearch(q, t.name)) : templates;
  }, [templates, query]);
  const selected = templates.find((t) => t.id === selectedId) ?? null;

  return (
    <div className="invite-qr-backdrop" onClick={() => { if (!busy) onClose(); }}>
      <div className="program-picker" role="dialog" aria-modal="true" aria-label={title} onClick={(e) => e.stopPropagation()}>
        <div className="program-picker-head">
          <div>
            <h2 className="program-picker-title">{title}</h2>
            <p className="program-picker-sub">{subtitle}</p>
          </div>
          <button type="button" className="program-picker-close" aria-label="Cerrar" disabled={busy} onClick={onClose}>✕</button>
        </div>

        {templates.length === 0 ? (
          <p className="program-picker-empty">Todavía no tenés programas en tu biblioteca. Creá uno desde Programas.</p>
        ) : (
          <>
            <div className="program-picker-search">
              <SearchIcon size={16} />
              <input autoFocus value={query} placeholder="Buscar programa…" aria-label="Buscar programa" onChange={(e) => setQuery(e.target.value)} />
            </div>
            <div className="program-picker-list" role="radiogroup" aria-label="Programas">
              {filtered.map((t) => (
                <button
                  key={t.id} type="button" role="radio" aria-checked={t.id === selectedId} disabled={busy}
                  className={`program-picker-item${t.id === selectedId ? ' selected' : ''}`}
                  onClick={() => setSelectedId(t.id)}
                >
                  <span className="program-picker-info">
                    <span className="program-picker-name">{t.name}</span>
                    <span className="program-picker-meta">{phases ? describeProgram(t, phases) : 'Cargando…'}</span>
                  </span>
                  <span className="program-picker-check">{t.id === selectedId ? <CheckIcon size={13} /> : null}</span>
                </button>
              ))}
              {filtered.length === 0 && <p className="program-picker-empty">Ningún programa coincide con "{query}".</p>}
            </div>
          </>
        )}

        {warning && <p className="program-picker-warning">{warning}</p>}

        <div className="program-picker-foot">
          <button type="button" className="btn secondary" disabled={busy} onClick={onClose}>Cancelar</button>
          <button type="button" className="btn primary" disabled={!selected || busy} onClick={() => { if (selected) onConfirm(selected); }}>
            {busy ? busyLabel : confirmLabel}
          </button>
        </div>
      </div>
    </div>
  );
}
