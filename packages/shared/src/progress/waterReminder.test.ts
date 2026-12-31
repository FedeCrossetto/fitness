import { describe, expect, it } from 'vitest';
import { planWaterReminders, recommendedWaterMl, stepWaterGoal, trackWaterDrinks } from './waterReminder';

const at = (time: string, day = 10) => { const [h, m] = time.split(':').map(Number); return new Date(2026, 5, day, h, m).getTime(); };
const clock = (ms: number) => { const d = new Date(ms); return `${d.getDate()} ${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`; };
const base = { from: 8 * 60, to: 22 * 60, goalMl: 2500, totalMl: 0, lastDrinkAt: null as number | null };
const today = (input: Partial<typeof base> & { now: number }) => planWaterReminders({ ...base, ...input }, 0);

describe('planWaterReminders', () => {
  it('cuenta desde la última carga y reparte lo que falta', () => {
    const [first] = today({ now: at('12:00'), lastDrinkAt: at('12:00'), totalMl: 1000 });
    // Faltan 1500 ml = 6 vasos en 10 horas: uno cada 100 minutos.
    expect(clock(first!.at)).toBe('10 13:40');
    expect(first).toMatchObject({ ml: 250, leftMl: 1500, sinceMinutes: 100 });
  });
  it('otra carga corre el aviso', () => {
    const before = today({ now: at('13:00'), lastDrinkAt: at('12:00'), totalMl: 1000 })[0]!;
    const after = today({ now: at('13:00'), lastDrinkAt: at('13:00'), totalMl: 1250 })[0]!;
    expect(after.at).toBeGreaterThan(before.at);
  });
  it('si viene atrasado avisa cada hora y nunca pide más de 500 ml', () => {
    const list = today({ now: at('19:00'), lastDrinkAt: at('19:00'), totalMl: 250, goalMl: 4000 });
    expect(clock(list[0]!.at)).toBe('10 20:00');
    expect(list.every((r) => r.ml <= 500)).toBe(true);
  });
  it('sin respuesta se espacian y no pasan del horario', () => {
    const list = today({ now: at('08:00'), lastDrinkAt: at('08:00'), totalMl: 250 });
    const gaps = list.slice(1).map((r, i) => r.at - list[i]!.at);
    expect(gaps.every((gap, i) => i === 0 || gap >= gaps[i - 1]!)).toBe(true);
    expect(list.length).toBeLessThanOrEqual(6);
    expect(list.every((r) => r.at <= at('22:00'))).toBe(true);
  });
  it('sin cargas empieza a la hora elegida', () => {
    const [first] = today({ now: at('07:00') });
    expect(clock(first!.at)).toBe('10 08:00');
    expect(first!.sinceMinutes).toBeNull();
    expect(today({ now: at('07:00') }).map((r) => r.opening)).toEqual([true, ...today({ now: at('08:00') }).map(() => false)]);
  });
  it('una carga de madrugada no adelanta los avisos', () => expect(today({ now: at('06:00'), lastDrinkAt: at('05:00'), totalMl: 250 })[0]!.at).toBeGreaterThan(at('08:59')));
  it('con la meta cumplida no avisa hoy, mañana sí', () => {
    const input = { ...base, now: at('15:00'), lastDrinkAt: at('15:00'), totalMl: 2500 };
    expect(planWaterReminders(input, 0)).toEqual([]);
    expect(clock(planWaterReminders(input, 1)[0]!.at)).toBe('11 08:00');
  });
  it('no pide más de lo que falta', () => expect(today({ now: at('18:00'), lastDrinkAt: at('18:00'), totalMl: 2400 })[0]!.ml).toBe(100));
  it('nunca deja avisos en el pasado ni demasiados para el teléfono', () => {
    const list = planWaterReminders({ ...base, now: at('21:30'), lastDrinkAt: at('09:00'), totalMl: 250, goalMl: 5000 });
    expect(list.every((r) => r.at > at('21:30'))).toBe(true);
    expect(list.length).toBeLessThanOrEqual(20);
  });
});

describe('trackWaterDrinks', () => {
  it('corregir vuelve a la carga anterior', () => {
    let list = trackWaterDrinks([], 500, 1);
    list = trackWaterDrinks(list, 750, 2);
    expect(list.at(-1)).toEqual({ totalMl: 750, at: 2 });
    expect(trackWaterDrinks(list, 750, 9)).toBe(list);
    expect(trackWaterDrinks(list, 500, 3).at(-1)).toEqual({ totalMl: 500, at: 1 });
    expect(trackWaterDrinks(list, 0, 3)).toEqual([]);
  });
});

describe('meta', () => {
  it('sube y baja a números redondos, con límites', () => {
    expect(stepWaterGoal(1600, 1)).toBe(1750);
    expect(stepWaterGoal(1600, -1)).toBe(1500);
    expect(stepWaterGoal(2500, 1)).toBe(2750);
    expect(stepWaterGoal(5000, 1)).toBe(5000);
    expect(stepWaterGoal(1000, -1)).toBe(1000);
  });
  it('recomendación según el sexo', () => expect([recommendedWaterMl('female'), recommendedWaterMl('male'), recommendedWaterMl(null)]).toEqual([1600, 2000, 2000]));
});
