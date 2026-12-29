import { useCallback, useEffect, useMemo, useState } from 'react';
import type { PersonalRecord } from '@reset-fitness/shared';
import type { PersonalRecordRow } from '@reset-fitness/shared/types/database';
import { supabase } from '@/lib/supabase';
import { fetchExerciseCatalog } from '@/lib/exerciseCatalog';
import { localizedExercise } from '@/lib/exerciseI18n';
import { useToast } from '@/hooks/useToast';
import { DumbbellIcon, PlusIcon, SearchIcon, TrashIcon } from '@/components/icons';

type CatalogExercise = { id: string; name: string; image_url: string | null; metadata: unknown };

const kg = (n: number): string => `${n.toLocaleString('es-AR', { maximumFractionDigits: 2 })} kg`;
const normalize = (text: string): string => text.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
const matches = (name: string, query: string): boolean => { const n = normalize(name); return normalize(query).split(/\s+/).filter(Boolean).every((w) => n.includes(w)); };
const todayIso = (): string => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
function fmtDate(iso: string): string {
  const [y, m, d] = iso.split('-').map(Number);
  return new Date(y, m - 1, d).toLocaleDateString('es-AR', { day: '2-digit', month: 'short', year: 'numeric' });
}

/** Mejores marcas del alumno por ejercicio: salen de sus entrenamientos y de las que se cargan a mano. */
export function RecordsPanel({ clientId }: { clientId: string }): React.JSX.Element {
  const { showToast } = useToast();
  const [records, setRecords] = useState<PersonalRecord[] | null>(null);
  const [manual, setManual] = useState<PersonalRecordRow[]>([]);
  const [failed, setFailed] = useState(false);
  const [query, setQuery] = useState('');
  const [adding, setAdding] = useState(false);

  const load = useCallback(async () => {
    const [best, own] = await Promise.all([
      supabase.rpc('get_personal_records', { p_user_id: clientId }),
      supabase.from('personal_records').select('*').eq('user_id', clientId).order('achieved_on', { ascending: false }),
    ]);
    setFailed(Boolean(best.error || own.error));
    if (best.data) setRecords(best.data);
    if (own.data) setManual(own.data);
  }, [clientId]);

  useEffect(() => { setRecords(null); setManual([]); void load(); }, [load]);

  const nameOf = (r: PersonalRecord): string => r.name_es || r.name;
  const rows = useMemo(
    () => (records ?? []).filter((r) => matches(nameOf(r), query)).sort((a, b) => b.weight_on.localeCompare(a.weight_on) || nameOf(a).localeCompare(nameOf(b))),
    [records, query],
  );
  const names = useMemo(() => new Map((records ?? []).map((r) => [r.exercise_id, nameOf(r)])), [records]);

  const remove = async (id: string) => {
    if (!window.confirm('¿Borrar esta marca cargada a mano?')) return;
    const { error } = await supabase.from('personal_records').delete().eq('id', id);
    if (error) { showToast('error', 'No pudimos borrar la marca.'); return; }
    await load();
  };

  return (
    <div className="card">
      <div className="records-head">
        <div>
          <div className="section-title">Récords de peso</div>
          <div className="sd-section-sub">Se actualizan solos con cada entrenamiento. El calentamiento no cuenta.</div>
        </div>
        <button type="button" className="btn primary" onClick={() => setAdding(true)}><PlusIcon size={15} /> Agregar récord</button>
      </div>

      {failed ? (
        <p className="muted records-empty">No pudimos cargar los récords. <button type="button" className="link-blue" onClick={() => void load()}>Reintentar</button></p>
      ) : records === null ? (
        <p className="muted records-empty">Cargando…</p>
      ) : records.length === 0 ? (
        <p className="muted records-empty">Todavía no hay récords. Aparecen cuando el alumno registra sus series, o podés cargar una marca que ya tenga.</p>
      ) : (
        <>
          {records.length > 6 && (
            <div className="program-picker-search records-search">
              <SearchIcon size={16} />
              <input value={query} placeholder="Buscar ejercicio…" aria-label="Buscar ejercicio" onChange={(e) => setQuery(e.target.value)} />
            </div>
          )}
          <div className="records-scroll">
            <table className="records-table">
              <thead><tr><th>Ejercicio</th><th>Peso máximo</th><th>1RM estimado</th><th>Mejor serie</th></tr></thead>
              <tbody>
                {rows.map((r) => (
                  <tr key={r.exercise_id}>
                    <td>
                      <span className="records-ex">
                        <span className="records-thumb">{r.image_url ? <img src={r.image_url} alt="" loading="lazy" /> : <DumbbellIcon size={16} />}</span>
                        {nameOf(r)}
                      </span>
                    </td>
                    <td><b>{kg(r.weight_kg)} × {r.weight_reps}</b><span>{fmtDate(r.weight_on)}</span></td>
                    <td><b>{kg(r.one_rm)}</b><span>{kg(r.one_rm_weight_kg)} × {r.one_rm_reps}</span></td>
                    <td><b>{kg(r.volume_kg)}</b><span>{kg(r.volume_weight_kg)} × {r.volume_reps}</span></td>
                  </tr>
                ))}
              </tbody>
            </table>
            {rows.length === 0 && <p className="muted records-empty">Ningún ejercicio coincide con "{query}".</p>}
          </div>
        </>
      )}

      {manual.length > 0 && (
        <div className="records-manual">
          <div className="records-manual-title">Cargados a mano</div>
          {manual.map((m) => (
            <div key={m.id} className="records-manual-row">
              <span>{names.get(m.exercise_id) ?? 'Ejercicio'}</span>
              <b>{kg(m.weight_kg)} × {m.reps}</b>
              <span className="muted">{fmtDate(m.achieved_on)}</span>
              <button type="button" aria-label={`Borrar ${names.get(m.exercise_id) ?? 'récord'}`} onClick={() => void remove(m.id)}><TrashIcon size={15} /></button>
            </div>
          ))}
        </div>
      )}

      {adding && <AddRecordModal clientId={clientId} onClose={() => setAdding(false)} onSaved={() => { setAdding(false); showToast('success', 'Récord guardado'); void load(); }} />}
    </div>
  );
}

function AddRecordModal({ clientId, onClose, onSaved }: { clientId: string; onClose: () => void; onSaved: () => void }): React.JSX.Element {
  const [catalog, setCatalog] = useState<(CatalogExercise & { label: string })[] | null>(null);
  const [query, setQuery] = useState('');
  const [exercise, setExercise] = useState<(CatalogExercise & { label: string }) | null>(null);
  const [weight, setWeight] = useState('');
  const [reps, setReps] = useState('1');
  const [date, setDate] = useState(todayIso());
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    void fetchExerciseCatalog<CatalogExercise>('id, name, image_url, metadata').then((rows) => {
      if (active) setCatalog(rows.map((r) => ({ ...r, label: localizedExercise(r, 'es').name })).sort((a, b) => a.label.localeCompare(b.label)));
    });
    return () => { active = false; };
  }, []);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape' && !busy) onClose(); };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [busy, onClose]);

  const results = useMemo(
    () => (catalog ?? []).filter((e) => matches(`${e.label} ${e.name}`, query)).slice(0, 60),
    [catalog, query],
  );

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!exercise || busy) return;
    const value = Math.round(Number(weight.trim().replace(',', '.')) * 100) / 100;
    const count = Number(reps);
    if (!(value > 0 && value <= 1000)) { setError('Poné un peso de hasta 1000 kg.'); return; }
    if (!Number.isInteger(count) || count < 1 || count > 100) { setError('Las repeticiones van de 1 a 100.'); return; }
    if (!date || date > todayIso()) { setError('Revisá la fecha.'); return; }
    setBusy(true);
    const { error: failure } = await supabase.from('personal_records').insert({ user_id: clientId, exercise_id: exercise.id, weight_kg: value, reps: count, achieved_on: date });
    setBusy(false);
    if (failure) { setError('No pudimos guardar el récord. Probá de nuevo.'); return; }
    onSaved();
  };

  return (
    <div className="invite-qr-backdrop" onClick={() => { if (!busy) onClose(); }}>
      <form className="program-picker" role="dialog" aria-modal="true" aria-label="Agregar récord" onClick={(e) => e.stopPropagation()} onSubmit={(e) => void save(e)}>
        <div className="program-picker-head">
          <div>
            <h2 className="program-picker-title">Agregar récord</h2>
            <p className="program-picker-sub">{exercise ? 'Cargá la mejor marca que tenga.' : 'Elegí el ejercicio.'}</p>
          </div>
          <button type="button" className="program-picker-close" aria-label="Cerrar" disabled={busy} onClick={onClose}>✕</button>
        </div>

        {exercise ? (
          <div className="records-form">
            <div className="records-chosen">
              <span className="records-thumb">{exercise.image_url ? <img src={exercise.image_url} alt="" /> : <DumbbellIcon size={16} />}</span>
              <b>{exercise.label}</b>
              <button type="button" className="link-blue" disabled={busy} onClick={() => setExercise(null)}>Cambiar</button>
            </div>
            <div className="records-fields">
              <label>Peso (kg)<input className="hevy-input" autoFocus inputMode="decimal" value={weight} placeholder="0" onChange={(e) => { setWeight(e.target.value); setError(null); }} /></label>
              <label>Repeticiones<input className="hevy-input" inputMode="numeric" value={reps} onChange={(e) => { setReps(e.target.value); setError(null); }} /></label>
              <label>Fecha<input className="hevy-input" type="date" max={todayIso()} value={date} onChange={(e) => { setDate(e.target.value); setError(null); }} /></label>
            </div>
            {error && <p className="records-error" role="alert">{error}</p>}
          </div>
        ) : (
          <>
            <div className="program-picker-search">
              <SearchIcon size={16} />
              <input autoFocus value={query} placeholder="Buscar ejercicio…" aria-label="Buscar ejercicio" onChange={(e) => setQuery(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter') e.preventDefault(); }} />
            </div>
            <div className="program-picker-list">
              {results.map((e) => (
                <button key={e.id} type="button" className="program-picker-item records-pick" onClick={() => setExercise(e)}>
                  <span className="records-thumb">{e.image_url ? <img src={e.image_url} alt="" loading="lazy" /> : <DumbbellIcon size={16} />}</span>
                  <span className="program-picker-name">{e.label}</span>
                </button>
              ))}
              {results.length === 0 && <p className="program-picker-empty">{catalog ? `Ningún ejercicio coincide con "${query}".` : 'Cargando…'}</p>}
            </div>
          </>
        )}

        <div className="program-picker-foot">
          <button type="button" className="btn secondary" disabled={busy} onClick={onClose}>Cancelar</button>
          <button type="submit" className="btn primary" disabled={!exercise || !weight.trim() || busy}>{busy ? 'Guardando…' : 'Guardar récord'}</button>
        </div>
      </form>
    </div>
  );
}
