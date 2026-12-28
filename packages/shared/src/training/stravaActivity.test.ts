import { describe, expect, it } from 'vitest';
import { stravaActivityToRow } from '../../../../supabase/functions/_shared/stravaActivity';

const now = new Date('2026-12-29T12:00:00Z');

describe('stravaActivityToRow', () => {
  it('convierte una corrida y usa la fecha local del alumno', () => {
    const row = stravaActivityToRow({
      id: 1, name: ' Rodaje ', sport_type: 'Run', type: 'Run', start_date: '2026-12-29T01:30:00Z', start_date_local: '2026-12-28T22:30:00Z',
      distance: 12034.5, moving_time: 4200, elapsed_time: 4300, average_heartrate: 148.2, device_name: 'Garmin Forerunner 265',
    }, 'u1', now);
    expect(row).toMatchObject({
      id: 1, user_id: 'u1', name: 'Rodaje', sport_type: 'Run', local_date: '2026-12-28', distance_m: 12034.5, moving_seconds: 4200,
      average_hr: 148.2, max_hr: null, device_name: 'Garmin Forerunner 265', fetched_at: '2026-12-29T12:00:00.000Z',
    });
  });

  it('tolera actividades sin distancia y descarta las inválidas', () => {
    expect(stravaActivityToRow({ id: 2, start_date: '2026-12-29T01:30:00Z', distance: 0 }, 'u1', now)).toMatchObject({ name: 'Actividad', distance_m: null, device_name: null });
    expect(stravaActivityToRow({ id: 3 }, 'u1', now)).toBeNull();
  });
});
