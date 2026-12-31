import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { WorkoutLogRow } from '@reset-fitness/shared/types/database';
import {
  CARDIO_KIND_COLOR, cardioKindLabel, formatCardioDuration, formatCardioTarget, formatCardioTime, formatLogDistance, averagePace,
  countSessionRecords, formatWorkoutVolume, sessionRecords, summarizeWorkoutForFeed, type CardioSessionResult, formatWorkoutDuration, workoutSeconds,
} from '@reset-fitness/shared';
import { supabase } from '@/lib/supabase';
import { Spinner } from '@/components/ui';
import { LikeIcon, ShareIcon, TrashIcon } from '@/components/icons';
import { resolveAvatarUrl, initials } from '@/lib/avatarUrl';
import { useWorkoutSocial, type WorkoutSocial } from '@/hooks/useWorkoutSocial';

interface Author { name: string; avatarUrl: string | null }

const PAGE = 3;

/** Feed de entrenamientos con infinite scroll: carga de a 3 y va trayendo más
 * (con spinner) a medida que se scrollea. Centraliza la carga social (likes +
 * comentarios) de los logs visibles. */
export function WorkoutFeed({
  clientId,
  author,
  viewer,
}: {
  clientId: string;
  author: Author;
  viewer: Author;
}): React.JSX.Element {
  const [items, setItems] = useState<WorkoutLogRow[]>([]);
  const [done, setDone] = useState(false);
  const sentinelRef = useRef<HTMLDivElement>(null);
  // Cada carga desde cero abre una tanda nueva: lo que llegue tarde de la
  // anterior (otro cliente, efecto repetido) se descarta.
  const runRef = useRef({ offset: 0, loading: false, done: false });

  const loadMore = useCallback(async () => {
    const run = runRef.current;
    if (run.loading || run.done) return;
    run.loading = true;
    const { data } = await supabase
      .from('workout_logs').select('*').eq('user_id', clientId)
      .order('date', { ascending: false }).order('created_at', { ascending: false })
      .range(run.offset, run.offset + PAGE - 1);
    if (runRef.current !== run) return;
    const rows = (data as WorkoutLogRow[] | null) ?? [];
    run.offset += rows.length;
    run.done = rows.length < PAGE;
    run.loading = false;
    setItems((prev) => [...prev, ...rows]);
    setDone(run.done);
  }, [clientId]);

  // Reset al cambiar de cliente.
  useEffect(() => {
    runRef.current = { offset: 0, loading: false, done: false };
    setItems([]); setDone(false);
    void loadMore();
  }, [clientId, loadMore]);

  // Infinite scroll: cuando el sentinel entra en viewport, cargamos más. Se
  // vuelve a observar tras cada página: si sigue a la vista, no habría aviso.
  useEffect(() => {
    const el = sentinelRef.current;
    if (!el) return;
    const io = new IntersectionObserver((entries) => {
      if (entries[0]?.isIntersecting) void loadMore();
    }, { rootMargin: '250px' });
    io.observe(el);
    return () => io.disconnect();
  }, [loadMore, done, items.length]);

  const logIds = useMemo(() => items.map((w) => w.id), [items]);
  const social = useWorkoutSocial(logIds);

  return (
    <>
      {items.map((w) => (
        <WorkoutPost key={w.id} workout={w} author={author} viewer={viewer} social={social} />
      ))}
      {!done && (
        <div ref={sentinelRef} style={{ display: 'flex', justifyContent: 'center', padding: '18px 0' }}>
          <Spinner size={22} />
        </div>
      )}
      {done && items.length === 0 && (
        <div className="card"><p className="muted" style={{ margin: 0 }}>Sin entrenamientos registrados.</p></div>
      )}
    </>
  );
}

interface ExerciseLine { name: string; sets: number; imageUrl: string | null; hasRecord: boolean }

/** Las columnas `date` son YYYY-MM-DD; `new Date(iso)` las lee como UTC y en
 * zonas UTC-negativas (Argentina) las corre un día atrás. Parseamos en local. */
function parseIsoDateLocal(iso: string): Date {
  const [y, m, d] = iso.split('-').map(Number);
  return new Date(y, m - 1, d);
}

function relativeEs(iso: string): string {
  const then = parseIsoDateLocal(iso).getTime();
  const days = Math.floor((Date.now() - then) / 86400000);
  if (days <= 0) return 'Hoy';
  if (days === 1) return 'Ayer';
  if (days < 7) return `Hace ${days} días`;
  if (days < 30) return `Hace ${Math.floor(days / 7)} sem`;
  return `Hace ${Math.floor(days / 30)} meses`;
}

/** Fecha + hora real de la sesión (performed_at) o la fecha del log como fallback. */
function fmtDateTime(w: WorkoutLogRow): string {
  if (w.performed_at) {
    return new Date(w.performed_at).toLocaleString('es-AR', {
      weekday: 'long', day: '2-digit', month: 'long', year: 'numeric',
      hour: '2-digit', minute: '2-digit',
    });
  }
  return parseIsoDateLocal(w.date).toLocaleDateString('es-AR', {
    weekday: 'long', day: '2-digit', month: 'long', year: 'numeric',
  });
}

function Avatar({ name, url, size = 34 }: { name: string; url: string | null; size?: number }): React.JSX.Element {
  const resolved = resolveAvatarUrl(url);
  return resolved ? (
    <span className="wp-avatar" style={{ width: size, height: size }}>
      <img src={resolved} alt="" />
    </span>
  ) : (
    <span className="wp-avatar wp-avatar--initial" style={{ width: size, height: size, fontSize: size * 0.4 }}>
      {initials(name)}
    </span>
  );
}

/** Lo que hizo el alumno en cada paso de la sesión, contra lo pedido. */
function CardioResultList({ result }: { result: CardioSessionResult }): React.JSX.Element {
  const [expanded, setExpanded] = useState(false);
  const visible = expanded ? result.steps : result.steps.slice(0, 5);
  return (
    <div className="wp-ex-list">
      <div className="wp-ex-label">Pasos · {result.completedSteps} de {result.totalSteps} completados</div>
      {visible.map((s, i) => {
        const reps = s.reps.map((r) => `${r.current}/${r.total}`).join(' · ');
        return (
          <div key={i} className="wp-step">
            <span className="cardio-dot" style={{ background: CARDIO_KIND_COLOR[s.kind] }} />
            <span className="wp-step-name">
              {s.note ?? cardioKindLabel(s.kind, result.sport)}
              {reps && <em>{reps}</em>}
            </span>
            <span className="wp-step-plan">{[formatCardioDuration(s.duration), formatCardioTarget(s.target)].filter(Boolean).join(' · ')}</span>
            <span className="wp-step-real">{s.seconds != null ? formatCardioTime(s.seconds) : 'No hecho'}</span>
          </div>
        );
      })}
      {result.steps.length > 5 && (
        <button type="button" className="wp-more" onClick={() => setExpanded((v) => !v)}>
          {expanded ? 'Ver menos' : `Ver los ${result.steps.length} pasos`}
        </button>
      )}
    </div>
  );
}

/** Un entrenamiento registrado, presentado como post social estilo Hevy:
 * header, stats, ejercicios con miniatura, barra de like/compartir y
 * comentarios. Los likes/comentarios los maneja useWorkoutSocial (funcional). */
export function WorkoutPost({
  workout: w,
  author,
  viewer,
  social,
}: {
  workout: WorkoutLogRow;
  author: Author;
  viewer: Author;
  social: WorkoutSocial;
}): React.JSX.Element {
  const [expanded, setExpanded] = useState(false);
  const [draft, setDraft] = useState('');
  const [posting, setPosting] = useState(false);
  const [photoSrc, setPhotoSrc] = useState<string | null>(null);

  // La foto del entreno vive en un bucket privado: hay que firmar la URL.
  useEffect(() => {
    if (!w.photo_url) { setPhotoSrc(null); return; }
    let cancelled = false;
    void (async () => {
      const { data } = await supabase.storage.from('progress-photos').createSignedUrl(w.photo_url!, 3600);
      if (!cancelled) setPhotoSrc(data?.signedUrl ?? null);
    })();
    return () => { cancelled = true; };
  }, [w.photo_url]);

  const lines: ExerciseLine[] = useMemo(() => {
    const detail = w.session_detail;
    if (detail && detail.exercises.length > 0) {
      const done = (ex: (typeof detail.exercises)[number]) => ex.sets.filter((s) => s.completed).length;
      // Lo que quedó sin hacer no se cuenta; si no marcó nada, se muestra lo planificado.
      const anyDone = detail.exercises.some((ex) => done(ex) > 0);
      return detail.exercises.filter((ex) => !anyDone || done(ex) > 0).map((ex) => ({
        name: ex.exerciseName,
        sets: anyDone ? done(ex) : ex.sets.length || ex.targetSets,
        imageUrl: ex.imageUrl,
        hasRecord: sessionRecords(ex).size > 0,
      }));
    }
    return summarizeWorkoutForFeed(w.session_detail).map((l) => ({ name: l.name, sets: l.completedSets, imageUrl: null, hasRecord: false }));
  }, [w.session_detail]);

  const recordCount = useMemo(() => countSessionRecords(w.session_detail?.exercises ?? []), [w.session_detail]);

  const visible = expanded ? lines : lines.slice(0, 3);
  const hidden = lines.length - visible.length;

  const likeCount = social.likeCount(w.id);
  const liked = social.likedByMe(w.id);
  const comments = social.comments(w.id);
  const volumeLabel = w.total_volume_kg != null && w.total_volume_kg > 0 ? formatWorkoutVolume(w.total_volume_kg) : '—';

  const isCardio = w.workout_type === 'cardio';
  const cardio = w.session_detail?.cardio ?? null;
  const pace = isCardio ? averagePace(workoutSeconds(w), w.distance, w.distance_unit, w.cardio_activity) : null;

  const submit = async () => {
    if (!draft.trim() || posting) return;
    setPosting(true);
    await social.addComment(w.id, draft);
    setDraft('');
    setPosting(false);
  };

  return (
    <article className="wp-card">
      <header className="wp-head">
        <Avatar name={author.name} url={author.avatarUrl} />
        <div style={{ minWidth: 0 }}>
          <div className="wp-author">{author.name}</div>
          <div className="wp-date date-label">{fmtDateTime(w)}</div>
        </div>
        <span className="wp-when">{relativeEs(w.date)}</span>
      </header>

      <h3 className="wp-title">{w.workout_name || 'Entrenamiento'}</h3>

      {(w.gym_name || w.visibility === 'public' || w.visibility === 'team') && (
        <div className="wp-meta">
          {w.gym_name && <span className="wp-tag">📍 {w.gym_name}</span>}
          {w.visibility === 'public' && <span className="wp-tag">👁 Público</span>}
          {w.visibility === 'team' && <span className="wp-tag">👥 Equipo</span>}
        </div>
      )}

      <div className="wp-stats">
        <div><span className="wp-stat-v">{formatWorkoutDuration(workoutSeconds(w))}</span><span className="wp-stat-l">Duración</span></div>
        {isCardio ? (
          <>
            <div><span className="wp-stat-v">{w.distance ? formatLogDistance(w.distance, w.distance_unit) : '—'}</span><span className="wp-stat-l">Distancia</span></div>
            <div><span className="wp-stat-v">{pace ?? '—'}</span><span className="wp-stat-l">Ritmo</span></div>
          </>
        ) : (
          <>
            <div><span className="wp-stat-v">{volumeLabel}</span><span className="wp-stat-l">Volumen</span></div>
            <div><span className="wp-stat-v">{w.completed_sets || '—'}</span><span className="wp-stat-l">Series</span></div>
          </>
        )}
        {recordCount > 0 && <div><span className="wp-stat-v">🏆 {recordCount}</span><span className="wp-stat-l">{recordCount === 1 ? 'Récord' : 'Récords'}</span></div>}
        <div><span className="wp-stat-v">{w.rpe != null ? `${w.rpe}/10` : '—'}</span><span className="wp-stat-l">RPE</span></div>
      </div>

      {photoSrc && (
        <div className="wp-photo">
          <img src={photoSrc} alt={`Foto del entrenamiento ${w.workout_name}`} />
        </div>
      )}

      {w.comments && (
        <p className="wp-note">“{w.comments}”</p>
      )}

      {cardio && cardio.steps.length > 0 && <CardioResultList result={cardio} />}

      {lines.length > 0 && (
        <div className="wp-ex-list">
          <div className="wp-ex-label">Ejercicios</div>
          {visible.map((ex, i) => (
            <div key={`${w.id}-${i}`} className="wp-ex">
              {ex.imageUrl ? (
                <span className="wp-ex-thumb"><img src={ex.imageUrl} alt="" /></span>
              ) : (
                <span className="wp-ex-thumb wp-ex-thumb--empty" aria-hidden />
              )}
              <span className="wp-ex-name">{ex.sets} {ex.sets === 1 ? 'serie' : 'series'} · {ex.name}{ex.hasRecord && <span title="Récord"> 🏆</span>}</span>
            </div>
          ))}
          {hidden > 0 && (
            <button type="button" className="wp-more" onClick={() => setExpanded(true)}>
              Ver {hidden} ejercicio{hidden === 1 ? '' : 's'} más
            </button>
          )}
          {expanded && lines.length > 3 && (
            <button type="button" className="wp-more" onClick={() => setExpanded(false)}>Ver menos</button>
          )}
        </div>
      )}

      {(likeCount > 0 || comments.length > 0) && (
        <div className="wp-counts">
          <span>{likeCount} me gusta</span>
          <span>{comments.length} comentario{comments.length === 1 ? '' : 's'}</span>
        </div>
      )}

      <div className="wp-actions">
        <button type="button" className={`wp-action${liked ? ' liked' : ''}`} onClick={() => void social.toggleLike(w.id)}>
          <LikeIcon size={18} filled={liked} /> Me gusta
        </button>
        <button
          type="button"
          className="wp-action"
          onClick={() => { void navigator.clipboard?.writeText(`${author.name} — ${w.workout_name}`); }}
        >
          <ShareIcon size={18} /> Compartir
        </button>
      </div>

      {comments.length > 0 && (
        <div className="wp-comments">
          {comments.map((c) => (
            <div key={c.id} className="wp-comment">
              <Avatar name={c.authorName} url={c.authorAvatar} size={28} />
              <div className="wp-comment-body">
                <span className="wp-comment-author">{c.authorName}</span>
                <span className="wp-comment-text">{c.body}</span>
              </div>
              {c.isMine && (
                <button type="button" className="wp-comment-del" onClick={() => void social.deleteComment(w.id, c.id)} aria-label="Borrar comentario">
                  <TrashIcon size={14} />
                </button>
              )}
            </div>
          ))}
        </div>
      )}

      <div className="wp-composer">
        <Avatar name={viewer.name} url={viewer.avatarUrl} size={28} />
        <input
          className="wp-composer-input"
          placeholder="Escribí un comentario…"
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          onKeyDown={(e) => { if (e.key === 'Enter') void submit(); }}
        />
        <button type="button" className="wp-post" disabled={!draft.trim() || posting} onClick={() => void submit()}>
          {posting ? '…' : 'Publicar'}
        </button>
      </div>

      <style>{`
        .wp-card { background: var(--surface); border: 1px solid var(--border); border-radius: var(--radius); padding: 18px; margin-bottom: 14px; box-shadow: var(--card-shadow); }
        .wp-head { display: flex; align-items: center; gap: 10px; }
        .wp-avatar { border-radius: 50%; overflow: hidden; flex-shrink: 0; display: inline-flex; align-items: center; justify-content: center; background: var(--surface-elevated); color: var(--text-secondary); font-weight: 700; }
        .wp-avatar img { width: 100%; height: 100%; object-fit: cover; }
        .wp-avatar--initial { background: var(--accent-soft); color: var(--accent-text); }
        .wp-author { font-weight: 650; font-size: 14px; }
        .wp-date { font-size: 12px; color: var(--text-tertiary); }
        .wp-when { margin-left: auto; font-size: 11.5px; color: var(--text-tertiary); white-space: nowrap; }
        .wp-title { font-size: 16px; font-weight: 700; margin: 12px 0 0; letter-spacing: -0.01em; }
        .wp-meta { display: flex; flex-wrap: wrap; gap: 6px; margin-top: 8px; }
        .wp-tag { font-size: 11.5px; color: var(--text-secondary); background: var(--surface-elevated); border-radius: var(--radius-pill); padding: 3px 10px; }
        .wp-photo { margin-top: 12px; border-radius: var(--radius); overflow: hidden; background: var(--surface-elevated); }
        .wp-photo img { display: block; width: 100%; max-height: 340px; object-fit: cover; }
        .wp-note { margin: 12px 0 0; font-size: 13.5px; font-style: italic; color: var(--text-secondary); border-left: 3px solid var(--accent-soft); padding-left: 10px; }
        .wp-stats { display: flex; gap: 26px; margin: 12px 0 4px; }
        .wp-stat-v { display: block; font-weight: 700; font-size: 14px; }
        .wp-stat-l { display: block; font-size: 11px; color: var(--text-tertiary); margin-top: 1px; }
        .wp-ex-list { margin-top: 12px; padding-top: 12px; border-top: 1px solid var(--border); }
        .wp-ex-label { font-size: 11px; font-weight: 700; color: var(--text-tertiary); text-transform: uppercase; letter-spacing: 0.04em; margin-bottom: 8px; }
        .wp-ex { display: flex; align-items: center; gap: 12px; padding: 5px 0; }
        .wp-ex-thumb { width: 40px; height: 40px; border-radius: 10px; overflow: hidden; flex-shrink: 0; background: var(--surface-elevated); display: inline-flex; align-items: center; justify-content: center; }
        .wp-ex-thumb img { width: 100%; height: 100%; object-fit: cover; }
        .wp-ex-thumb--empty { border: 1px dashed var(--border-strong); }
        .wp-ex-name { font-size: 13.5px; font-weight: 500; }
        .wp-step { display: flex; align-items: center; gap: 10px; padding: 5px 0; font-size: 13px; font-variant-numeric: tabular-nums; }
        .wp-step-name { flex: 1; min-width: 0; font-weight: 500; }
        .wp-step-name em { font-style: normal; font-weight: 400; color: var(--text-tertiary); margin-left: 8px; font-size: 12px; }
        .wp-step-plan { color: var(--text-tertiary); }
        .wp-step-real { min-width: 64px; text-align: right; font-weight: 650; }
        .wp-more { display: block; width: 100%; text-align: center; background: none; border: none; color: var(--text-secondary); font-size: 12.5px; font-weight: 600; padding: 8px 0 2px; cursor: pointer; }
        .wp-more:hover { color: var(--accent-text); }
        .wp-counts { display: flex; justify-content: space-between; font-size: 12px; color: var(--text-tertiary); margin-top: 12px; padding-top: 12px; border-top: 1px solid var(--border); }
        .wp-actions { display: flex; margin-top: 6px; padding-top: 6px; border-top: 1px solid var(--border); }
        .wp-action { flex: 1; display: inline-flex; align-items: center; justify-content: center; gap: 7px; background: none; border: none; cursor: pointer; padding: 9px 0; font-size: 13px; font-weight: 600; color: var(--text-secondary); border-radius: 8px; transition: background 120ms ease, color 120ms ease; }
        .wp-action:hover { background: var(--surface-elevated); color: var(--text-primary); }
        .wp-action.liked { color: var(--accent-text); }
        .wp-action.liked svg { transform-origin: left bottom; animation: wp-like 420ms ease-out; }
        @keyframes wp-like { 0% { transform: rotate(14deg) scale(0.78); } 45% { transform: rotate(-16deg) scale(1.18); } 75% { transform: rotate(4deg) scale(0.97); } 100% { transform: none; } }
        @media (prefers-reduced-motion: reduce) { .wp-action.liked svg { animation: none; } }
        .wp-comments { margin-top: 10px; display: flex; flex-direction: column; gap: 10px; }
        .wp-comment { display: flex; align-items: flex-start; gap: 8px; }
        .wp-comment-body { background: var(--surface-elevated); border-radius: 12px; padding: 7px 11px; font-size: 13px; min-width: 0; }
        .wp-comment-author { font-weight: 650; margin-right: 6px; }
        .wp-comment-text { color: var(--text-primary); overflow-wrap: anywhere; }
        .wp-comment-del { margin-left: auto; background: none; border: none; color: var(--text-tertiary); cursor: pointer; padding: 4px; flex-shrink: 0; }
        .wp-comment-del:hover { color: var(--bad); }
        .wp-composer { display: flex; align-items: center; gap: 8px; margin-top: 12px; }
        .wp-composer-input { flex: 1; min-width: 0; background: var(--surface-elevated); border: 1px solid var(--border); border-radius: var(--radius-pill); padding: 8px 14px; font-size: 13px; color: var(--text-primary); outline: none; transition: border-color 120ms ease; }
        .wp-composer-input:focus { border-color: var(--accent-ring); }
        .wp-post { background: none; border: none; color: var(--accent-text); font-weight: 700; font-size: 13px; cursor: pointer; padding: 6px 4px; flex-shrink: 0; }
        .wp-post:disabled { color: var(--text-tertiary); cursor: default; }
      `}</style>
    </article>
  );
}
