import { useEffect, useMemo, useState } from 'react';
import { matchesSearch } from '@reset-fitness/shared';
import type { ExerciseRow } from '@reset-fitness/shared/types/database';
import { supabase } from '@/lib/supabase';
import { useToast } from '@/hooks/useToast';
import { DumbbellIcon, PlusIcon, SearchIcon } from '@/components/icons';
import { ExerciseDetailModal } from '@/components/ExerciseDetailModal';
import { useTranslation } from '@/hooks/useTranslation';
import { fetchExerciseCatalog } from '@/lib/exerciseCatalog';
import { localizedExercise } from '@/lib/exerciseI18n';

/** Catálogo de ejercicios — búsqueda + detalle simple. La creación de un
 * ejercicio propio pide solo el nombre (sin editor de músculos/equipo/
 * instrucciones en detalle, por ahora — ver conversación de scope). */
export function ExerciseLibraryPage(): React.JSX.Element {
  const { showToast } = useToast();
  const { language } = useTranslation();
  const [query, setQuery] = useState('');
  const [results, setResults] = useState<ExerciseRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [selected, setSelected] = useState<ExerciseRow | null>(null);
  const [createOpen, setCreateOpen] = useState(false);
  const [newName, setNewName] = useState('');
  const [creating, setCreating] = useState(false);

  // Cargamos todo el catálogo una vez y filtramos en cliente, así la búsqueda
  // matchea tanto el nombre en inglés como el traducido al español.
  useEffect(() => {
    let active = true;
    setLoading(true);
    void (async () => {
      const data = await fetchExerciseCatalog<ExerciseRow>('*');
      if (!active) return;
      setResults(data);
      setLoading(false);
    })();
    return () => { active = false; };
  }, []);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    const withName = results.map((ex) => ({ ex, label: localizedExercise(ex, language).name }));
    const list = !q
      ? withName
      : withName.filter(({ ex, label }) => matchesSearch(q, label, ex.name));
    return list.sort((a, b) => a.label.localeCompare(b.label));
  }, [results, query, language]);

  const createExercise = async () => {
    if (!newName.trim() || creating) return;
    setCreating(true);
    const { data, error } = await supabase.from('exercises').insert({ name: newName.trim(), exercise_type: 'custom' }).select().single();
    setCreating(false);
    if (error || !data) { showToast('error', 'No pudimos crear el ejercicio.'); return; }
    showToast('success', 'Ejercicio creado.');
    setResults((prev) => [data as ExerciseRow, ...prev]);
    setSelected(data as ExerciseRow);
    setCreateOpen(false);
    setNewName('');
  };

  return (
    <div>
      <div className="row-between">
        <div>
          <h1 className="page-title">Ejercicios</h1>
          <p className="page-sub">Buscá ejercicios existentes o creá los tuyos propios.</p>
        </div>
        <button type="button" className="btn primary" onClick={() => setCreateOpen(true)}>
          <PlusIcon size={15} /> Ejercicio personalizado
        </button>
      </div>

      <div className="card" style={{ padding: 16, marginTop: 16 }}>
        <div className="search-field" style={{ width: '100%', maxWidth: 420, marginBottom: 16 }}>
          <SearchIcon size={16} />
          <input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Buscar ejercicios…" />
        </div>
        {loading ? (
          <div className="muted" style={{ padding: 12 }}>Buscando…</div>
        ) : filtered.length === 0 ? (
          <div className="muted" style={{ padding: 12 }}>Sin resultados.</div>
        ) : (
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(280px, 1fr))', gap: 4 }}>
            {filtered.map(({ ex, label }) => (
              <button key={ex.id} type="button" className="picker-row" onClick={() => setSelected(ex)}>
                <div
                  className="ex-thumb ex-thumb-icon"
                  aria-hidden
                  style={ex.image_url ? { backgroundImage: `url(${ex.image_url})` } : undefined}
                >
                  {ex.image_url ? null : <DumbbellIcon size={14} />}
                </div>
                <div className="ex-info">
                  <span className="ex-name">{label}</span>
                  {(() => { const m = localizedExercise(ex, language).muscle; return m && m !== '—' ? <span className="muted ex-sub">{m}</span> : null; })()}
                </div>
              </button>
            ))}
          </div>
        )}
      </div>

      {selected && (
        <ExerciseDetailModal exercise={selected} onClose={() => setSelected(null)} />
      )}

      {createOpen && (
        <div className="invite-qr-backdrop" onClick={() => setCreateOpen(false)}>
          <div className="add-client-modal" onClick={(e) => e.stopPropagation()}>
            <div style={{ fontWeight: 700, fontSize: 17, marginBottom: 16 }}>Ejercicio personalizado</div>
            <div className="add-client-section-label">Nombre</div>
            <input
              className="add-client-email-input"
              style={{ width: '100%' }}
              placeholder="Ej: Sentadilla búlgara"
              value={newName}
              onChange={(e) => setNewName(e.target.value)}
              autoFocus
              onKeyDown={(e) => { if (e.key === 'Enter') void createExercise(); }}
            />
            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8, marginTop: 20 }}>
              <button type="button" className="btn secondary" onClick={() => setCreateOpen(false)}>Cancelar</button>
              <button type="button" className="btn primary" disabled={!newName.trim() || creating} onClick={() => void createExercise()}>
                {creating ? 'Creando…' : 'Crear'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
