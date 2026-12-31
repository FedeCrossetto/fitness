import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { EQUIPMENT_KINDS, EQUIPMENT_LABELS, MUSCLE_FILTERS, equipmentKind, exerciseVideo, matchesSearch } from '@reset-fitness/shared';
import type { ExerciseRow } from '@reset-fitness/shared/types/database';
import { supabase } from '@/lib/supabase';
import { useAuth } from '@/hooks/useAuth';
import { ArrowUpIcon, DumbbellIcon, PlusIcon, SearchIcon } from '@/components/icons';
import { EmptyState } from '@/components/ui';
import { ExerciseBulkUploadModal } from '@/components/ExerciseBulkUploadModal';
import { ExerciseDetailModal } from '@/components/ExerciseDetailModal';
import { ExerciseEditorModal } from '@/components/ExerciseEditorModal';
import { useTranslation } from '@/hooks/useTranslation';
import { fetchExerciseCatalog } from '@/lib/exerciseCatalog';
import { STORAGE_LIMIT_BYTES } from '@/lib/exerciseFiles';
import { localizedExercise } from '@/lib/exerciseI18n';
import { formatBytes } from '@/lib/videoCompressor';

type Section = 'reset' | 'mine';

/** Librería: los ejercicios que trae Reset y los propios del entrenador, con sus videos. */
export function ExerciseLibraryPage(): React.JSX.Element {
  const { session } = useAuth();
  const { language } = useTranslation();
  const userId = session?.user.id;
  const [params, setParams] = useSearchParams();
  const section: Section = params.get('seccion') === 'mis' ? 'mine' : 'reset';
  const [query, setQuery] = useState('');
  const [equipment, setEquipment] = useState('');
  const [muscle, setMuscle] = useState('');
  const [rows, setRows] = useState<ExerciseRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [selected, setSelected] = useState<ExerciseRow | null>(null);
  const [editing, setEditing] = useState<ExerciseRow | 'new' | null>(null);
  const [bulk, setBulk] = useState<File[] | null>(null);
  const [usedBytes, setUsedBytes] = useState<number | null>(null);
  const filesRef = useRef<HTMLInputElement>(null);

  const refreshUsage = useCallback(() => {
    void supabase.rpc('storage_used').then(({ data }) => { if (typeof data === 'number') setUsedBytes(data); });
  }, []);

  // Se carga todo una vez y se filtra acá, así la búsqueda encuentra el nombre en español y en inglés.
  useEffect(() => {
    let active = true;
    void fetchExerciseCatalog<ExerciseRow>('*').then((data) => {
      if (!active) return;
      setRows(data);
      setLoading(false);
    });
    refreshUsage();
    return () => { active = false; };
  }, [refreshUsage]);

  const bySection = useMemo(() => ({
    reset: rows.filter((row) => !row.trainer_id),
    mine: rows.filter((row) => row.trainer_id === userId),
  }), [rows, userId]);

  const filtered = useMemo(() => bySection[section]
    .map((ex) => ({ ex, loc: localizedExercise(ex, language) }))
    .filter(({ ex, loc }) => matchesSearch(query, loc.name, ex.name)
      && (!equipment || equipmentKind(ex.equipment, ex.name) === equipment)
      && (!muscle || (ex.target_muscles ?? []).includes(muscle)))
    .sort((a, b) => a.loc.name.localeCompare(b.loc.name, undefined, { numeric: true })), [bySection, section, query, equipment, muscle, language]);

  const show = (next: Section) => setParams(next === 'mine' ? { seccion: 'mis' } : {}, { replace: true });
  const upsert = (row: ExerciseRow) => setRows((prev) => (prev.some((r) => r.id === row.id) ? prev.map((r) => (r.id === row.id ? row : r)) : [row, ...prev]));
  const filtering = !!(query || equipment || muscle);

  const actions = (
    <div className="ex-lib-actions">
      <button type="button" className="btn secondary" onClick={() => filesRef.current?.click()}><ArrowUpIcon size={15} /> Subir varios videos</button>
      <button type="button" className="btn primary" onClick={() => setEditing('new')}><PlusIcon size={15} /> Nuevo ejercicio</button>
    </div>
  );

  return (
    <div>
      <div className="row-between">
        <div>
          <h1 className="page-title">Librería de ejercicios</h1>
          <p className="page-sub">
            {section === 'reset' ? 'Incluidos en Reset, con modelo 3D. Los ve cualquier persona en la app.' : 'Los tuyos, con tus videos. Los ven solo tus alumnos con plan.'}
          </p>
        </div>
        {section === 'mine' && actions}
      </div>
      <input ref={filesRef} type="file" accept="video/*,.mov,.mkv" multiple hidden onChange={(e) => { const picked = [...(e.target.files ?? [])]; e.target.value = ''; if (picked.length) setBulk(picked); }} />

      <div className="card" style={{ padding: 0, marginTop: 16 }}>
        <div className="act-header" role="tablist">
          <button type="button" role="tab" aria-selected={section === 'reset'} className={`act-tab${section === 'reset' ? ' active' : ''}`} onClick={() => show('reset')}>Ejercicios Reset <span className="ex-lib-count">{loading ? '' : bySection.reset.length}</span></button>
          <button type="button" role="tab" aria-selected={section === 'mine'} className={`act-tab${section === 'mine' ? ' active' : ''}`} onClick={() => show('mine')}>Mis ejercicios <span className="ex-lib-count">{loading ? '' : bySection.mine.length}</span></button>
        </div>

        <div className="ex-lib-filters">
          <div className="search-field">
            <SearchIcon size={16} />
            <input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Buscar ejercicios…" aria-label="Buscar ejercicios" />
          </div>
          <select className="picker-select" value={muscle} onChange={(e) => setMuscle(e.target.value)} aria-label="Músculo">
            <option value="">Todos los músculos</option>
            {MUSCLE_FILTERS.map((m) => <option key={m.value} value={m.value}>{m[language]}</option>)}
          </select>
          <select className="picker-select" value={equipment} onChange={(e) => setEquipment(e.target.value)} aria-label="Equipo">
            <option value="">Todo el equipo</option>
            {EQUIPMENT_KINDS.map((kind) => <option key={kind} value={kind}>{EQUIPMENT_LABELS[kind][language]}</option>)}
          </select>
          {section === 'mine' && usedBytes !== null && <StorageMeter used={usedBytes} />}
        </div>

        <div className="ex-lib-body">
          {loading ? (
            <div className="muted" style={{ padding: 12 }}>Cargando…</div>
          ) : filtered.length === 0 && section === 'mine' && !filtering ? (
            <EmptyState icon={<DumbbellIcon size={22} />} title="Todavía no subiste ejercicios" sub="Subí tus videos: quedan listos para usar en las rutinas de tus alumnos." action={{ label: 'Subir videos', onClick: () => filesRef.current?.click() }} />
          ) : filtered.length === 0 ? (
            <div className="muted" style={{ padding: 12 }}>Sin resultados.</div>
          ) : section === 'reset' ? (
            <div className="ex-lib-list">
              {filtered.map(({ ex, loc }) => (
                <button key={ex.id} type="button" className="picker-row" onClick={() => setSelected(ex)}>
                  <div className="ex-thumb ex-thumb-icon" aria-hidden style={ex.image_url ? { backgroundImage: `url(${ex.image_url})` } : undefined}>
                    {ex.image_url ? null : <DumbbellIcon size={14} />}
                  </div>
                  <div className="ex-info">
                    <span className="ex-name">{loc.name}</span>
                    {loc.muscle !== '—' && <span className="muted ex-sub">{loc.muscle}</span>}
                  </div>
                </button>
              ))}
            </div>
          ) : (
            <div className="ex-lib-grid">
              {filtered.map(({ ex, loc }) => (
                <button key={ex.id} type="button" className="ex-tile" onClick={() => setSelected(ex)}>
                  <span className="ex-tile-cover">
                    {ex.image_url ? <img src={ex.image_url} alt="" loading="lazy" decoding="async" /> : <DumbbellIcon size={22} />}
                    {!exerciseVideo(ex.video_url) && <span className="ex-tile-tag">Sin video</span>}
                  </span>
                  <span className="ex-tile-name">{loc.name}</span>
                  <span className="muted ex-sub">{[loc.muscle, EQUIPMENT_LABELS[equipmentKind(ex.equipment, ex.name)][language]].filter((text) => text !== '—').join(' · ')}</span>
                </button>
              ))}
            </div>
          )}
        </div>
      </div>

      {selected && (
        <ExerciseDetailModal
          exercise={selected}
          onClose={() => setSelected(null)}
          onEdit={selected.trainer_id === userId ? () => { setEditing(selected); setSelected(null); } : undefined}
        />
      )}
      {editing && userId && (
        <ExerciseEditorModal
          exercise={editing === 'new' ? null : editing}
          trainerId={userId}
          onClose={() => setEditing(null)}
          onSaved={(row) => { upsert(row); setEditing(null); show('mine'); refreshUsage(); }}
          onDeleted={(id) => { setRows((prev) => prev.filter((row) => row.id !== id)); setEditing(null); refreshUsage(); }}
        />
      )}
      {bulk && userId && (
        <ExerciseBulkUploadModal files={bulk} trainerId={userId} existing={bySection.mine} onCreated={upsert} onClose={() => { setBulk(null); refreshUsage(); }} />
      )}
    </div>
  );
}

function StorageMeter({ used }: { used: number }): React.JSX.Element {
  const ratio = Math.min(1, used / STORAGE_LIMIT_BYTES);
  return (
    <div className={`ex-storage${ratio > 0.92 ? ' tight' : ''}`} title="Incluye todo lo guardado en Reset: ejercicios 3D, fotos y videos.">
      <span className="ex-progress"><i style={{ width: `${ratio * 100}%` }} /></span>
      <span>Quedan {formatBytes(Math.max(0, STORAGE_LIMIT_BYTES - used))}</span>
    </div>
  );
}
