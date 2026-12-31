import { useCallback, useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import type { ProfileRow, ProgramRow, WorkoutLogRow, MealLogRow, ProgressPhotoRow, BodyMeasurementRow } from '@reset-fitness/shared/types/database';
import { formatMacroDisplay, formatLogDistance, buildTrophyLeaderboard, type TrophyRankPeriod, formatWorkoutDuration, formatWorkoutVolume, summarizeWorkoutForFeed, workoutSeconds, matchesSearch } from '@reset-fitness/shared';
import { anyClient, supabase } from '@/lib/supabase';
import { whatsappLink } from '@/lib/whatsapp';
import { isoDay } from '@/lib/timestamps';
import { currentPhase, resolveActiveProgramKey } from '@/lib/activeProgram';
import { useAuth } from '@/hooks/useAuth';
import { useTranslation } from '@/hooks/useTranslation';
import { UserReports } from '@/components/UserReports';
import { TrophyIcon, UsersIcon, CheckIcon, DumbbellIcon } from '@/components/icons';
import { AreaChart } from '@/components/charts';
import { brand } from '@/theme/brand';
import { ErrorState, Lightbox, useCountUp } from '@/components/ui';
import { UserAvatar } from '@/components/UserAvatar';
import { ClientListCard } from '@/components/ClientListCard';

// ── Types ──────────────────────────────────────────────────────────────────

type ClientMin = Pick<ProfileRow, 'id' | 'full_name' | 'avatar_url' | 'goal' | 'created_at'>;

type ActivityType = 'workout' | 'meal' | 'photo' | 'measurement' | 'joined';

interface ActivityCopy {
  clientDefault: string;
  workoutCompleted: string;
  workoutIncomplete: string;
  workoutDefault: string;
  formatMeals: (n: number) => string;
  set: string;
  sets: string;
  formatMealDetail: (kcal: number, protein: string, carbs: string, fat: string) => string;
  photoUploaded: string;
  measurementLogged: string;
  measurementDefault: string;
  formatWeight: (kg: number) => string;
  formatFat: (pct: number) => string;
  joinedVerb: string;
  joinedDetail: string;
}

interface Activity {
  id: string;
  clientId: string;
  clientName: string;
  clientAvatar?: string | null;
  type: ActivityType;
  verb: string;
  detail: string;
  thumb?: string | null;
  createdAt: string;
  workoutTitle?: string;
  workoutStats?: string;
  workoutLines?: string[];
}

// ── Constants ──────────────────────────────────────────────────────────────

const TYPE_COLORS: Record<ActivityType, { color: string; dot: string }> = {
  workout:     { color: '#16a34a', dot: '#16a34a' },
  meal:        { color: '#f59e0b', dot: '#f59e0b' },
  photo:       { color: '#6366f1', dot: '#6366f1' },
  measurement: { color: '#0ea5e9', dot: '#0ea5e9' },
  joined:      { color: '#ec4899', dot: '#ec4899' },
};

// ── Helpers ────────────────────────────────────────────────────────────────

function relativeTime(iso: string, copy: {
  now: string;
  min: (n: number) => string;
  hour: (n: number) => string;
  yesterday: string;
  days: (n: number) => string;
}): string {
  const diff = Date.now() - new Date(iso).getTime();
  const m = Math.floor(diff / 60000);
  if (m < 1) return copy.now;
  if (m < 60) return copy.min(m);
  const h = Math.floor(m / 60);
  if (h < 24) return copy.hour(h);
  const d = Math.floor(h / 24);
  if (d === 1) return copy.yesterday;
  return copy.days(d);
}

// ── Activity builder ───────────────────────────────────────────────────────

type MealLogForFeed = Pick<
  MealLogRow,
  'id' | 'user_id' | 'date' | 'energy_kcal' | 'protein_g' | 'carbs_g' | 'fat_g' | 'is_included' | 'created_at'
>;

function buildMealDayActivities(
  clients: ClientMin[],
  mLogs: MealLogForFeed[],
  copy: ActivityCopy,
): Activity[] {
  const byId = new Map(clients.map((s) => [s.id, s]));
  const byDay = new Map<string, MealLogForFeed[]>();

  for (const m of mLogs) {
    const key = `${m.user_id}:${m.date}`;
    const list = byDay.get(key);
    if (list) list.push(m);
    else byDay.set(key, [m]);
  }

  const items: Activity[] = [];

  for (const dayMeals of byDay.values()) {
    let kcal = 0;
    let protein = 0;
    let carbs = 0;
    let fat = 0;
    let count = 0;
    let lastAt = '';

    for (const m of dayMeals) {
      if (!m.is_included) continue;
      count += 1;
      kcal += m.energy_kcal ?? 0;
      protein += m.protein_g ?? 0;
      carbs += m.carbs_g ?? 0;
      fat += m.fat_g ?? 0;
      if (m.created_at > lastAt) lastAt = m.created_at;
    }

    if (count === 0) continue;

    const userId = dayMeals[0].user_id;
    const date = dayMeals[0].date;
    const s = byId.get(userId);
    if (!s) continue;

    items.push({
      id: `md-${userId}-${date}`,
      clientId: userId,
      clientName: s.full_name ?? copy.clientDefault,
      clientAvatar: s.avatar_url,
      type: 'meal',
      verb: copy.formatMeals(count),
      detail: copy.formatMealDetail(kcal, formatMacroDisplay(protein), formatMacroDisplay(carbs), formatMacroDisplay(fat)),
      createdAt: lastAt,
    });
  }

  return items;
}

function buildActivities(
  clients: ClientMin[],
  wLogs: Pick<
    WorkoutLogRow,
    | 'id'
    | 'user_id'
    | 'workout_name'
    | 'workout_type'
    | 'completed'
    | 'created_at'
    | 'duration_min'
    | 'elapsed_seconds'
    | 'duration_seconds'
    | 'total_volume_kg'
    | 'session_detail'
    | 'distance'
    | 'distance_unit'
  >[],
  mLogs: MealLogForFeed[],
  pPhotos: Pick<ProgressPhotoRow, 'id' | 'user_id' | 'photo_url' | 'position' | 'created_at'>[],
  bMeasurements: Pick<BodyMeasurementRow, 'id' | 'user_id' | 'weight_kg' | 'body_fat_pct' | 'created_at'>[],
  copy: ActivityCopy,
): Activity[] {
  const byId = new Map(clients.map((s) => [s.id, s]));

  const items: Activity[] = [];

  for (const w of wLogs) {
    const s = byId.get(w.user_id);
    if (!s) continue;
    const title = w.workout_name ?? (w.workout_type ?? copy.workoutDefault);
    const lines = summarizeWorkoutForFeed(w.session_detail).map(
      (line) => `${line.completedSets} ${line.completedSets === 1 ? copy.set : copy.sets} · ${line.name}`,
    );
    const statsParts = [
      formatWorkoutDuration(workoutSeconds(w)),
      w.distance ? formatLogDistance(w.distance, w.distance_unit) : null,
      w.total_volume_kg ? formatWorkoutVolume(w.total_volume_kg) : null,
    ].filter(Boolean);
    items.push({
      id: `w-${w.id}`,
      clientId: w.user_id,
      clientName: s.full_name ?? copy.clientDefault,
      clientAvatar: s.avatar_url,
      type: 'workout',
      verb: w.completed ? copy.workoutCompleted : copy.workoutIncomplete,
      detail: title,
      workoutTitle: title,
      workoutStats: statsParts.join(' · '),
      workoutLines: lines.slice(0, 4),
      createdAt: w.created_at,
    });
  }

  items.push(...buildMealDayActivities(clients, mLogs, copy));

  for (const p of pPhotos) {
    const s = byId.get(p.user_id);
    if (!s) continue;
    items.push({
      id: `p-${p.id}`,
      clientId: p.user_id,
      clientName: s.full_name ?? copy.clientDefault,
      clientAvatar: s.avatar_url,
      type: 'photo',
      verb: copy.photoUploaded,
      detail: p.position,
      thumb: p.photo_url,
      createdAt: p.created_at,
    });
  }

  for (const b of bMeasurements) {
    const s = byId.get(b.user_id);
    if (!s) continue;
    const parts: string[] = [];
    if (b.weight_kg != null) parts.push(copy.formatWeight(b.weight_kg));
    if (b.body_fat_pct != null) parts.push(copy.formatFat(b.body_fat_pct));
    items.push({
      id: `b-${b.id}`,
      clientId: b.user_id,
      clientName: s.full_name ?? copy.clientDefault,
      clientAvatar: s.avatar_url,
      type: 'measurement',
      verb: copy.measurementLogged,
      detail: parts.join(' · ') || copy.measurementDefault,
      createdAt: b.created_at,
    });
  }

  // New clients (created_at in last 7 days)
  const cutoff = Date.now() - 7 * 86400000;
  for (const s of clients) {
    if (new Date(s.created_at).getTime() >= cutoff) {
      items.push({
        id: `j-${s.id}`,
        clientId: s.id,
        clientName: s.full_name ?? copy.clientDefault,
        clientAvatar: s.avatar_url,
        type: 'joined',
        verb: copy.joinedVerb,
        detail: copy.joinedDetail,
        createdAt: s.created_at,
      });
    }
  }

  return items.sort((a, b) => (a.createdAt < b.createdAt ? 1 : -1));
}

/** Alumno con su adherencia de la semana y su última actividad real (login). */
interface RosterClient {
  id: string;
  full_name: string | null;
  avatar_url: string | null;
  phone: string | null;
  lastLoginAt: string | null;
  /** Días entrenables que el programa le asigna esta semana (0 = sin plan). */
  assignedThisWeek: number;
  /** Entrenamientos que completó desde el lunes. */
  completedThisWeek: number;
}

/** Lunes de la semana actual en formato YYYY-MM-DD (local). */
function weekStartIso(): string {
  const now = new Date();
  const monday = new Date(now);
  monday.setDate(now.getDate() - ((now.getDay() + 6) % 7));
  monday.setHours(0, 0, 0, 0);
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${monday.getFullYear()}-${pad(monday.getMonth() + 1)}-${pad(monday.getDate())}`;
}

// ── Page ───────────────────────────────────────────────────────────────────

export function DashboardPage(): React.JSX.Element {
  const { session, profile } = useAuth();
  const { t, i18n, language } = useTranslation();
  const navigate = useNavigate();
  const userId = session?.user.id;

  const activityCopy = useMemo<ActivityCopy>(() => ({
    clientDefault: t.dashboard.activity_student_default,
    workoutCompleted: t.dashboard.activity_workout_completed,
    workoutIncomplete: t.dashboard.activity_workout_incomplete,
    workoutDefault: t.dashboard.activity_workout_default,
    set: t.dashboard.activity_set,
    sets: t.dashboard.activity_sets,
    formatMeals: (n) => (n === 1 ? t.dashboard.activity_meal_one : i18n(t.dashboard.activity_meals, { n })),
    formatMealDetail: (kcal, protein, carbs, fat) =>
      i18n(t.dashboard.activity_meal_detail, {
        kcal: Math.round(kcal),
        protein,
        carbs,
        fat,
      }),
    photoUploaded: t.dashboard.activity_photo,
    measurementLogged: t.dashboard.activity_measurement,
    measurementDefault: t.dashboard.activity_measurement_default,
    formatWeight: (n) => i18n(t.dashboard.activity_measurement_weight, { n }),
    formatFat: (n) => i18n(t.dashboard.activity_measurement_fat, { n }),
    joinedVerb: t.dashboard.activity_joined,
    joinedDetail: t.dashboard.activity_joined_detail,
  }), [t, i18n, language]);

  const relativeCopy = useMemo(() => ({
    now: t.dashboard.relative_now,
    min: (n: number) => i18n(t.dashboard.relative_min, { n }),
    hour: (n: number) => i18n(t.dashboard.relative_hour, { n }),
    yesterday: t.dashboard.relative_yesterday,
    days: (n: number) => i18n(t.dashboard.relative_days, { n }),
  }), [t, i18n, language]);

  const filterTabs = useMemo(
    () =>
      [
        { key: 'all' as const, label: t.dashboard.activity_filter_all },
        { key: 'workout' as const, label: t.dashboard.activity_filter_workout },
        { key: 'meal' as const, label: t.dashboard.activity_filter_meal },
        { key: 'photo' as const, label: t.dashboard.activity_filter_photo },
        { key: 'measurement' as const, label: t.dashboard.activity_filter_measurement },
      ],
    [t, language],
  );

  const typeLabels = useMemo<Record<ActivityType, string>>(
    () => ({
      workout: t.dashboard.activity_type_workout,
      meal: t.dashboard.activity_type_meal,
      photo: t.dashboard.activity_type_photo,
      measurement: t.dashboard.activity_type_measurement,
      joined: t.dashboard.activity_type_joined,
    }),
    [t, language],
  );

  // Left panel state
  const [clients, setClients]         = useState<ClientMin[]>([]);
  const [clientCount, setClientCount] = useState<number | null>(null);
  const [pendingCount, setPendingCount] = useState(0);
  const [requestCount, setRequestCount] = useState(0);
  // Adherencia semanal + actividad real (login) de cada alumno.
  const [roster, setRoster]             = useState<RosterClient[]>([]);
  const [rosterLoading, setRosterLoading] = useState(true);
  const [peopleModal, setPeopleModal]   = useState<'active' | 'inactive' | null>(null);
  const [workouts, setWorkouts]         = useState<Pick<WorkoutLogRow, 'date' | 'completed'>[]>([]);
  const [range, setRange]               = useState<30 | 90>(30);
  const [trophyRaw, setTrophyRaw]           = useState<{ user_id: string; date: string }[]>([]);
  const [trophyClients, setTrophyClients]   = useState<{ id: string; full_name: string | null; avatar_url: string | null; goal: string | null }[]>([]);
  const [trophyPeriod, setTrophyPeriod]     = useState<TrophyRankPeriod>('30d');
  const [loadingRank, setLoadingRank]       = useState(true);

  // Activity feed state
  const [activities, setActivities] = useState<Activity[]>([]);
  const [loadingFeed, setLoadingFeed] = useState(true);
  const [filter, setFilter]           = useState<ActivityType | 'all'>('all');
  const [loadError, setLoadError]     = useState<string | null>(null);
  const [reloadTick, setReloadTick]   = useState(0);
  // Buckets privados: resolvemos URLs firmadas para los thumbnails del feed.
  const [thumbs, setThumbs]           = useState<Record<string, string>>({});
  const [lightbox, setLightbox]       = useState<{ src: string; caption: string } | null>(null);

  const formatTrophyCount = useCallback(
    (n: number) => (n === 1 ? t.dashboard.trophy_rank_count_one : i18n(t.dashboard.trophy_rank_count, { n })),
    [t, i18n, language],
  );

  const formatTrophyStreak = useCallback(
    (n: number) => i18n(t.dashboard.trophy_rank_streak, { n }),
    [t, i18n, language],
  );

  const trophyPeriodOptions = useMemo(
    () => [
      { key: '30d' as const, label: t.dashboard.trophy_rank_period_30d },
      { key: 'month' as const, label: t.dashboard.trophy_rank_period_month },
      { key: 'all' as const, label: t.dashboard.trophy_rank_period_all },
    ],
    [t, language],
  );

  const trophyRank = useMemo(() => {
    const goalByUser = new Map(trophyClients.map((c) => [c.id, c.goal]));
    return buildTrophyLeaderboard(
      trophyClients,
      trophyRaw,
      trophyPeriod,
      t.dashboard.activity_student_default,
      language === 'es' ? 'es-AR' : 'en-US',
    ).map((entry) => ({
      ...entry,
      subtitle: goalByUser.get(entry.userId) ?? t.profile.no_goal,
    }));
  }, [trophyClients, trophyRaw, trophyPeriod, t.dashboard.activity_student_default, t.profile.no_goal, language]);

  useEffect(() => {
    if (!userId) return;
    let active = true;
    setLoadError(null);

    void (async () => {
     try {
      setLoadingRank(true);
      // ── Stats queries ────────────────────────────────────────────────────
      const since90 = new Date();
      since90.setDate(since90.getDate() - 90);

      const [{ count: sc }, { data: pending }, { data: requests }, { data: clientsData }, { data: wl }] = await Promise.all([
        supabase.from('profiles').select('id', { count: 'exact', head: true }).eq('trainer_id', userId).eq('client_status', 'active').is('free_since', null),
        supabase.from('profiles').select('id').eq('trainer_id', userId).eq('client_status', 'pending').is('free_since', null),
        anyClient.from('evaluation_requests').select('client_id').eq('trainer_id', userId).eq('status', 'pending'),
        supabase
          .from('profiles')
          .select('id, full_name, avatar_url, goal, created_at')
          .eq('trainer_id', userId)
          .eq('client_status', 'active')
          .is('free_since', null)
          .order('created_at', { ascending: false })
          .limit(20),
        supabase
          .from('workout_logs')
          .select('date, completed')
          .gte('date', isoDay(since90)),
      ]);

      if (!active) return;
      setClientCount(sc ?? 0);
      const asking = new Set(((requests ?? []) as { client_id: string }[]).map((r) => r.client_id));
      setRequestCount(asking.size);
      setPendingCount(((pending ?? []) as { id: string }[]).filter((p) => !asking.has(p.id)).length);
      setClients((clientsData as ClientMin[] | null) ?? []);
      setWorkouts((wl as Pick<WorkoutLogRow, 'date' | 'completed'>[] | null) ?? []);

      const { data: allActive } = await supabase
        .from('profiles')
        .select('id, full_name, avatar_url, goal')
        .eq('trainer_id', userId)
        .eq('client_status', 'active')
        .is('free_since', null);

      const activeClients = allActive ?? [];
      const activeIds = activeClients.map((p) => p.id);

      if (activeIds.length === 0) {
        setTrophyClients([]);
        setTrophyRaw([]);
        setLoadingRank(false);
      } else {
        const { data: trophyRows, error: trophyErr } = await supabase
          .from('user_trophy_days')
          .select('user_id, date')
          .in('user_id', activeIds);

        if (trophyErr) throw trophyErr;

        if (!active) return;
        setTrophyClients(activeClients);
        setTrophyRaw(trophyRows ?? []);
        setLoadingRank(false);
      }

      // ── Activity feed queries ─────────────────────────────────────────────
      const allClients = (clientsData as ClientMin[] | null) ?? [];
      const ids = allClients.map((s) => s.id);

      if (ids.length === 0) {
        setLoadingFeed(false);
        return;
      }

      const since7 = new Date();
      since7.setDate(since7.getDate() - 7);
      const since7Iso = since7.toISOString();
      const since7Date = isoDay(since7);

      const [
        { data: wLogs },
        { data: mLogs },
        { data: pPhotos },
        { data: bMeas },
      ] = await Promise.all([
        supabase
          .from('workout_logs')
          .select('id, user_id, workout_name, workout_type, completed, created_at, duration_min, duration_seconds, elapsed_seconds, total_volume_kg, session_detail, distance, distance_unit')
          .in('user_id', ids)
          .gte('created_at', since7Iso)
          .order('created_at', { ascending: false })
          .limit(40),
        supabase
          .from('meal_logs')
          .select('id, user_id, date, energy_kcal, protein_g, carbs_g, fat_g, is_included, created_at')
          .in('user_id', ids)
          .gte('date', since7Date)
          .order('created_at', { ascending: false })
          .limit(500),
        supabase
          .from('progress_photos')
          .select('id, user_id, photo_url, position, created_at')
          .in('user_id', ids)
          .gte('created_at', since7Iso)
          .order('created_at', { ascending: false })
          .limit(20),
        supabase
          .from('body_measurements')
          .select('id, user_id, weight_kg, body_fat_pct, created_at')
          .in('user_id', ids)
          .gte('created_at', since7Iso)
          .order('created_at', { ascending: false })
          .limit(20),
      ]);

      if (!active) return;

      setActivities(buildActivities(
        allClients,
        (wLogs ?? []) as Parameters<typeof buildActivities>[1],
        (mLogs ?? []) as Parameters<typeof buildActivities>[2],
        (pPhotos ?? []) as Parameters<typeof buildActivities>[3],
        (bMeas ?? []) as Parameters<typeof buildActivities>[4],
        activityCopy,
      ));
      setLoadingFeed(false);
     } catch (err) {
      if (active) {
        setLoadError(err instanceof Error ? err.message : 'No pudimos cargar el panel.');
        setLoadingFeed(false);
        setLoadingRank(false);
      }
     }
    })();

    return () => { active = false; };
  }, [userId, reloadTick, activityCopy]);

  // ── Roster: adherencia de la semana + actividad real (login) ──────────────
  const loadRoster = useCallback(async () => {
    if (!userId) return;
    const monday = weekStartIso();

    const { data: rows } = await supabase
      .from('profiles')
      .select('id, full_name, avatar_url, phone, last_login_at, assigned_program_key')
      .eq('trainer_id', userId)
      .eq('client_status', 'active')
      .is('free_since', null);

    const people = (rows ?? []) as {
      id: string; full_name: string | null; avatar_url: string | null;
      phone: string | null; last_login_at: string | null; assigned_program_key: string | null;
    }[];
    if (people.length === 0) { setRoster([]); setRosterLoading(false); return; }

    // El programa vigente se resuelve por fecha: `assigned_program_key` solo se
    // recalcula al escribir, y queda viejo cuando un programa agendado arranca.
    const { data: programRows } = await supabase.from('programs').select('*').eq('purchased', false).in('client_id', people.map((p) => p.id));
    const programsByClient = new Map<string, ProgramRow[]>();
    for (const p of (programRows ?? []) as ProgramRow[]) {
      programsByClient.set(p.client_id!, [...(programsByClient.get(p.client_id!) ?? []), p]);
    }
    const activeKey = (p: { id: string; assigned_program_key: string | null }): string | null => {
      const own = programsByClient.get(p.id);
      return own ? resolveActiveProgramKey(own) : p.assigned_program_key;
    };

    // Días entrenables por programa (descanso no cuenta como asignado).
    const keys = [...new Set(people.map(activeKey).filter((k): k is string => !!k))];
    const daysByKey = new Map<string, number>();
    if (keys.length > 0) {
      const { data: phaseRows } = await supabase
        .from('training_phases')
        .select('id, program_key, duration_weeks')
        .in('program_key', keys)
        .order('sort_order');
      // De un programa con etapas cuenta solo la de esta semana.
      const allPhases = (phaseRows ?? []) as { id: string; program_key: string | null; duration_weeks: number | null }[];
      const startByKey = new Map([...programsByClient.values()].flat().map((p) => [p.program_key, p.start_date]));
      const phases = keys.flatMap((key) => currentPhase(allPhases.filter((p) => p.program_key === key), startByKey.get(key) ?? null) ?? []);
      const keyByPhase = new Map(phases.map((p) => [p.id, p.program_key]));

      if (phases.length > 0) {
        const { data: dayRows } = await supabase
          .from('training_days')
          .select('phase_id, day_type')
          .in('phase_id', phases.map((p) => p.id));
        for (const d of (dayRows ?? []) as { phase_id: string; day_type: string }[]) {
          if (d.day_type === 'descanso') continue;
          const key = keyByPhase.get(d.phase_id);
          if (!key) continue;
          daysByKey.set(key, (daysByKey.get(key) ?? 0) + 1);
        }
      }
    }

    // Entrenamientos completados desde el lunes.
    const { data: logs } = await supabase
      .from('workout_logs')
      .select('user_id')
      .in('user_id', people.map((p) => p.id))
      .gte('date', monday);
    const doneByUser = new Map<string, number>();
    for (const l of (logs ?? []) as { user_id: string }[]) {
      doneByUser.set(l.user_id, (doneByUser.get(l.user_id) ?? 0) + 1);
    }

    setRoster(people.map((p) => ({
      id: p.id,
      full_name: p.full_name,
      avatar_url: p.avatar_url,
      phone: p.phone,
      lastLoginAt: p.last_login_at,
      assignedThisWeek: daysByKey.get(activeKey(p) ?? '') ?? 0,
      completedThisWeek: doneByUser.get(p.id) ?? 0,
    })));
    setRosterLoading(false);
  }, [userId]);

  useEffect(() => { void loadRoster(); }, [loadRoster, reloadTick]);

  // Realtime: cuando un alumno abre sesión, su actividad se actualiza sola.
  useEffect(() => {
    if (!userId) return;
    const channel = supabase
      .channel(`dash-logins-${userId}`)
      .on(
        'postgres_changes',
        { event: 'UPDATE', schema: 'public', table: 'profiles', filter: `trainer_id=eq.${userId}` },
        (payload) => {
          const row = payload.new as { id: string; last_login_at: string | null };
          setRoster((prev) => prev.map((c) => (c.id === row.id ? { ...c, lastLoginAt: row.last_login_at } : c)));
        },
      )
      .subscribe();
    return () => { void supabase.removeChannel(channel); };
  }, [userId]);

  // Firma los paths de los thumbnails (fotos de progreso y comidas) de buckets privados.
  useEffect(() => {
    const pending = activities.filter(
      (a) => a.thumb && !a.thumb.startsWith('http') && thumbs[a.thumb] === undefined,
    );
    if (pending.length === 0) return;
    let active = true;
    void (async () => {
      const entries = await Promise.all(
        pending.map(async (a) => {
          const bucket = a.type === 'photo' ? 'progress-photos' : 'meal-photos';
          const { data } = await supabase.storage.from(bucket).createSignedUrl(a.thumb!, 3600);
          return [a.thumb!, data?.signedUrl ?? null] as const;
        }),
      );
      if (!active) return;
      setThumbs((prev) => {
        const next = { ...prev };
        for (const [path, url] of entries) if (url) next[path] = url;
        return next;
      });
    })();
    return () => { active = false; };
  }, [activities, thumbs]);

  // Chart helpers
  const windowed = useMemo(() => {
    const cutoff = new Date();
    cutoff.setDate(cutoff.getDate() - range);
    return workouts.filter((w) => new Date(w.date) >= cutoff);
  }, [workouts, range]);

  /**
   * Adherencia semanal: sobre los alumnos QUE TIENEN plan asignado esta semana,
   * qué porcentaje completó todos sus entrenamientos. Los alumnos sin plan no
   * cuentan (no se les puede exigir adherencia).
   */
  const weeklyAdherence = useMemo(() => {
    const withPlan = roster.filter((c) => c.assignedThisWeek > 0);
    if (withPlan.length === 0) return null;
    const done = withPlan.filter((c) => c.completedThisWeek >= c.assignedThisWeek).length;
    return { pct: Math.round((done / withPlan.length) * 100), done, total: withPlan.length };
  }, [roster]);

  // Activo = abrió la app en los últimos 7 días (login real).
  const { activeClients, inactiveClients } = useMemo(() => {
    const cutoff = Date.now() - 7 * 86400000;
    const isActive = (c: RosterClient) =>
      c.lastLoginAt != null && new Date(c.lastLoginAt).getTime() >= cutoff;
    return {
      activeClients: roster.filter(isActive),
      inactiveClients: roster.filter((c) => !isActive(c)),
    };
  }, [roster]);

  const series = useMemo(() => {
    const buckets = range === 30 ? 10 : 12;
    const counts  = Array(buckets).fill(0) as number[];
    const now = Date.now();
    const ms  = range * 86400000;
    for (const w of windowed) {
      const t   = new Date(w.date).getTime();
      const idx = Math.min(buckets - 1, Math.floor(((t - (now - ms)) / ms) * buckets));
      if (idx >= 0) counts[idx] += 1;
    }
    return counts;
  }, [windowed, range]);

  const filtered = useMemo(
    () => (filter === 'all' ? activities : activities.filter((a) => a.type === filter)),
    [activities, filter]
  );

  return (
    <div className="dash-with-panel">

      {/* ── Left: stats + chart + clients ─────────────────────────────── */}
      <div className="dash-left">
        <div className="dash-greeting">
          <span className="dash-date">
            {new Date().toLocaleDateString(language === 'es' ? 'es-AR' : 'en-US', {
              weekday: 'long', day: 'numeric', month: 'long',
            })}
          </span>
          <h1 className="dash-title">
            {profile?.full_name?.split(' ')[0] ?? 'Panel'}
          </h1>
        </div>

        {requestCount > 0 ? (
          <button type="button" className="dash-pending-banner" onClick={() => navigate('/clients?tab=mentoria')}>
            <span>{i18n(t.dashboard.request_banner, { count: requestCount })}</span>
            <span className="dash-pending-banner-link">{t.dashboard.request_review} →</span>
          </button>
        ) : null}

        <UserReports />

        {pendingCount > 0 ? (
          <button
            type="button"
            className="dash-pending-banner"
            onClick={() => navigate('/clients?tab=pending')}
          >
            <span>{i18n(t.dashboard.pending_banner, { count: pendingCount })}</span>
            <span className="dash-pending-banner-link">{t.dashboard.pending_review} →</span>
          </button>
        ) : null}

        {/* Stats strip */}
        <div className="stats-strip">
          <StatBlock
            value={clientCount ?? '—'}
            label={t.dashboard.clients}
            icon={<UsersIcon size={18} />}
            onClick={() => navigate('/clients')}
          />
          <StatBlock
            value={weeklyAdherence ? `${weeklyAdherence.pct}%` : '—'}
            label={t.dashboard.weekly_adherence}
            hint={weeklyAdherence
              ? i18n(t.dashboard.weekly_adherence_hint, { done: weeklyAdherence.done, total: weeklyAdherence.total })
              : t.dashboard.weekly_adherence_empty}
            icon={<CheckIcon size={18} />}
          />
          <StatBlock
            value={rosterLoading ? '—' : activeClients.length}
            label={t.dashboard.active_7d}
            icon={<TrophyIcon size={18} />}
            onClick={() => setPeopleModal('active')}
          />
          <StatBlock
            value={rosterLoading ? '—' : inactiveClients.length}
            label={t.dashboard.inactive_7d}
            icon={<DumbbellIcon size={18} />}
            onClick={() => setPeopleModal('inactive')}
          />
        </div>

        {/* Chart (full width) */}
        <div className="card dash-chart-card">
          <div className="dash-chart-header">
            <div>
              <div className="dash-chart-title">{t.dashboard.chart_title}</div>
              <div className="dash-chart-sub">{t.dashboard.chart_sub}</div>
            </div>
            <div className="segmented">
              <button className={range === 30 ? 'active' : ''} onClick={() => setRange(30)}>30d</button>
              <button className={range === 90 ? 'active' : ''} onClick={() => setRange(90)}>90d</button>
            </div>
          </div>
          <div className="dash-chart-body">
            <AreaChart values={series} height={148} color={brand.color.primary} />
          </div>
        </div>

        <ClientListCard
          entries={trophyRank}
          loading={loadingRank}
          title={t.dashboard.trophy_rank_title}
          emptyMessage={t.dashboard.trophy_rank_empty}
          period={trophyPeriod}
          periodOptions={trophyPeriodOptions}
          onPeriodChange={setTrophyPeriod}
          formatCount={formatTrophyCount}
          formatStreak={formatTrophyStreak}
          onClientClick={(id) => navigate(`/clients/${id}`)}
        />
      </div>

      {/* ── Right: activity panel ───────────────────────────────────────── */}
      <div className="dash-right">
        {/* Panel header */}
        <div className="act-panel-hd">
          <span className="act-panel-title">{t.dashboard.activity}</span>
          <span className="act-panel-dot" />
          <span className="act-panel-live">{t.dashboard.live}</span>
        </div>

        {/* Filter chips */}
        <div className="act-panel-filters">
          {filterTabs.map((tab) => (
            <button
              key={tab.key}
              className={`act-chip${filter === tab.key ? ' active' : ''}`}
              onClick={() => setFilter(tab.key)}
            >
              {tab.label}
            </button>
          ))}
        </div>

        {/* Feed */}
        {loadError ? (
          <ErrorState message={loadError} onRetry={() => setReloadTick((n) => n + 1)} />
        ) : loadingFeed ? (
          <div className="act-panel-empty">
            <span className="muted" style={{ fontSize: 13 }}>{t.dashboard.loading_feed}</span>
          </div>
        ) : filtered.length === 0 ? (
          <div className="act-panel-empty">
            <TrophyIcon size={28} />
            <p>{t.dashboard.empty_feed}</p>
            {clients.length === 0 && (
              <button className="btn secondary sm" onClick={() => navigate('/clients')}>
                {t.dashboard.link_clients}
              </button>
            )}
          </div>
        ) : (
          <div className="act-panel-feed">
            {filtered.map((a) => (
              <div
                key={a.id}
                className="act-panel-item"
                onClick={() => navigate(`/clients/${a.clientId}`)}
                role="button"
                tabIndex={0}
              >
                {/* Avatar + type dot */}
                <div className="act-panel-avatar-wrap">
                  <UserAvatar name={a.clientName} url={a.clientAvatar} size="sm" />
                  <span
                    className="act-panel-type-dot"
                    style={{ background: TYPE_COLORS[a.type].dot }}
                    title={typeLabels[a.type]}
                  />
                </div>

                {/* Content */}
                <div className="act-panel-body">
                  <div className="act-panel-text">
                    <strong>{a.clientName}</strong> {a.verb}
                  </div>
                  {a.type === 'workout' && a.workoutTitle ? (
                    <div className="act-workout-card">
                      <div className="act-workout-title">{a.workoutTitle}</div>
                      {a.workoutStats ? <div className="act-workout-stats">{a.workoutStats}</div> : null}
                      {a.workoutLines && a.workoutLines.length > 0 ? (
                        <ul className="act-workout-lines">
                          {a.workoutLines.map((line) => (
                            <li key={line}>{line}</li>
                          ))}
                        </ul>
                      ) : null}
                    </div>
                  ) : (
                    <div className="act-panel-detail">{a.detail}</div>
                  )}
                  <div className="act-panel-meta">
                    <span
                      className="act-panel-badge"
                      style={{
                        background: TYPE_COLORS[a.type].color + '18',
                        color: TYPE_COLORS[a.type].color,
                      }}
                    >
                      {typeLabels[a.type]}
                    </span>
                    <span className="act-panel-time">{relativeTime(a.createdAt, relativeCopy)}</span>
                  </div>
                </div>

                {/* Photo thumb */}
                {a.thumb && (a.thumb.startsWith('http') ? a.thumb : thumbs[a.thumb]) && (
                  <img
                    src={a.thumb.startsWith('http') ? a.thumb : thumbs[a.thumb]}
                    alt=""
                    className="act-panel-thumb"
                    style={{ cursor: 'zoom-in' }}
                    onClick={(e) => {
                      e.stopPropagation();
                      const url = a.thumb!.startsWith('http') ? a.thumb! : thumbs[a.thumb!];
                      if (url) setLightbox({ src: url, caption: `${a.clientName} · ${a.detail}` });
                    }}
                  />
                )}
              </div>
            ))}
          </div>
        )}
      </div>

      <Lightbox
        src={lightbox?.src ?? null}
        caption={lightbox?.caption}
        onClose={() => setLightbox(null)}
      />

      {peopleModal && (
        <PeopleModal
          title={peopleModal === 'active' ? t.dashboard.active_7d : t.dashboard.inactive_7d}
          people={peopleModal === 'active' ? activeClients : inactiveClients}
          onClose={() => setPeopleModal(null)}
          onOpenProfile={(id) => { setPeopleModal(null); navigate(`/clients/${id}`); }}
        />
      )}
    </div>
  );
}

// ── PeopleModal ────────────────────────────────────────────────────────────

/** Listado de alumnos activos/inactivos con acceso al perfil y a WhatsApp. */
function PeopleModal({
  title, people, onClose, onOpenProfile,
}: {
  title: string;
  people: RosterClient[];
  onClose: () => void;
  onOpenProfile: (id: string) => void;
}): React.JSX.Element {
  const { t, i18n } = useTranslation();
  const [query, setQuery] = useState('');
  const filtered = people.filter((p) =>
    matchesSearch(query, p.full_name),
  );

  const relative = (iso: string | null): string => {
    if (!iso) return t.dashboard.never_logged_in;
    const days = Math.floor((Date.now() - new Date(iso).getTime()) / 86400000);
    if (days <= 0) return t.dashboard.last_login_today;
    if (days === 1) return t.dashboard.last_login_yesterday;
    return i18n(t.dashboard.last_login_days, { n: days });
  };

  return (
    <div className="pm-backdrop" onClick={onClose} role="presentation">
      <div className="pm-card" onClick={(e) => e.stopPropagation()} role="dialog" aria-label={title}>
        <div className="pm-head">
          <h2 className="pm-title">{title}</h2>
          <button type="button" className="pm-close" onClick={onClose} aria-label={t.ui.cancel}>×</button>
        </div>

        <input
          className="pm-search"
          placeholder={t.dashboard.search_client}
          value={query}
          onChange={(e) => setQuery(e.target.value)}
        />

        {filtered.length === 0 ? (
          <p className="pm-empty">{t.dashboard.no_clients_here}</p>
        ) : (
          <ul className="pm-list">
            {filtered.map((p) => {
              const wa = whatsappLink(p.phone);
              return (
                <li key={p.id} className="pm-row">
                  <UserAvatar name={p.full_name ?? '?'} url={p.avatar_url} size="md" />
                  <div className="pm-info">
                    <span className="pm-name">{p.full_name ?? '—'}</span>
                    <span className="pm-sub">{relative(p.lastLoginAt)}</span>
                  </div>
                  {wa ? (
                    <a className="pm-btn pm-btn--wa" href={wa} target="_blank" rel="noreferrer">
                      WhatsApp
                    </a>
                  ) : (
                    <span className="pm-btn pm-btn--disabled" title={t.dashboard.no_phone_tooltip}>
                      WhatsApp
                    </span>
                  )}
                  <button type="button" className="pm-btn pm-btn--primary" onClick={() => onOpenProfile(p.id)}>
                    {t.dashboard.see_profile}
                  </button>
                </li>
              );
            })}
          </ul>
        )}
      </div>

      <style>{`
        .pm-backdrop { position: fixed; inset: 0; background: rgba(15,23,42,0.45); display: flex; align-items: center; justify-content: center; z-index: 90; padding: 20px; }
        .pm-card { background: var(--surface); border-radius: var(--radius); width: min(620px, 100%); max-height: 80vh; display: flex; flex-direction: column; padding: 22px; box-shadow: 0 24px 60px rgba(0,0,0,0.25); }
        .pm-head { display: flex; align-items: center; justify-content: space-between; margin-bottom: 16px; }
        .pm-title { font-size: 18px; font-weight: 700; margin: 0; }
        .pm-close { background: none; border: none; font-size: 26px; line-height: 1; color: var(--text-tertiary); cursor: pointer; padding: 0 4px; }
        .pm-close:hover { color: var(--text-primary); }
        .pm-search { width: 100%; background: var(--surface-elevated); border: 1px solid var(--border); border-radius: var(--radius-pill); padding: 10px 16px; font-size: 14px; color: var(--text-primary); outline: none; margin-bottom: 14px; }
        .pm-search:focus { border-color: var(--accent-ring); }
        .pm-empty { color: var(--text-tertiary); font-size: 14px; margin: 18px 0; text-align: center; }
        .pm-list { list-style: none; margin: 0; padding: 0; overflow-y: auto; display: flex; flex-direction: column; gap: 8px; }
        .pm-row { display: flex; align-items: center; gap: 12px; padding: 10px 4px; border-bottom: 1px solid var(--border); }
        .pm-row:last-child { border-bottom: none; }
        .pm-info { flex: 1; min-width: 0; display: flex; flex-direction: column; }
        .pm-name { font-size: 14px; font-weight: 650; }
        .pm-sub { font-size: 12px; color: var(--text-tertiary); }
        .pm-btn { font-size: 12.5px; font-weight: 650; border-radius: 8px; padding: 8px 14px; border: 1px solid var(--border); background: var(--surface); color: var(--text-primary); cursor: pointer; text-decoration: none; white-space: nowrap; }
        .pm-btn--wa:hover { border-color: #25D366; color: #128C7E; }
        .pm-btn--primary { background: var(--accent); border-color: var(--accent); color: #fff; }
        .pm-btn--primary:hover { filter: brightness(1.06); }
        .pm-btn--disabled { opacity: 0.45; cursor: not-allowed; color: var(--text-tertiary); }
      `}</style>
    </div>
  );
}

// ── StatBlock ──────────────────────────────────────────────────────────────

function StatBlock({
  value, label, delta, since, icon, onClick, hint,
}: {
  value: number | string | null;
  label: string;
  delta?: number;
  accent?: string;
  icon?: React.ReactNode;
  since?: string;
  /** Si se pasa, la tarjeta es un botón (navega o abre un modal). */
  onClick?: () => void;
  hint?: string;
}): React.JSX.Element {
  const up = (delta ?? 0) >= 0;
  const numeric = typeof value === 'number' ? value : null;
  const animated = useCountUp(numeric ?? 0);
  const display = numeric !== null ? Math.round(animated).toLocaleString('es-AR') : (value ?? '—');
  const body = (
    <>
      {icon && <div className="stat-block-icon">{icon}</div>}
      <div className="stat-block-value">{display}</div>
      <div className="stat-block-label">{label}</div>
      {hint && <div className="stat-block-hint">{hint}</div>}
      {delta != null && (
        <div className={`stat-block-delta ${up ? 'up' : 'down'}`}>
          {up ? '+' : ''}{Math.abs(delta).toFixed(0)}%
          {since && <span className="stat-block-since">{since}</span>}
        </div>
      )}
    </>
  );
  if (!onClick) return <div className="stat-block">{body}</div>;
  return (
    <button type="button" className="stat-block stat-block--clickable" onClick={onClick}>
      {body}
    </button>
  );
}
