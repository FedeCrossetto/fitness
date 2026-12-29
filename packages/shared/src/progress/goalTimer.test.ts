import { describe, expect, it } from 'vitest';
import { goalMinutes } from './goalTimer';

const goal = (text: string, rest = {}) => ({ text, goal_type: 'custom' as const, target_unit: 'boolean' as const, target_value: 1, auto_track: false, ...rest });

describe('goalMinutes', () => {
  it('lee los minutos del texto', () => {
    expect(goalMinutes(goal('Meditar 5 min'))).toBe(5);
    expect(goalMinutes(goal('Estirar 10 minutos'))).toBe(10);
    expect(goalMinutes(goal('Stretch for 15 minutes'))).toBe(15);
    expect(goalMinutes(goal("Caminar 30'"))).toBe(30);
  });
  it('meditar sin número son 5', () => expect(goalMinutes(goal('Meditar'))).toBe(5));
  it('usa la meta en minutos del coach', () => expect(goalMinutes(goal('Movilidad', { target_unit: 'minutes', target_value: 12 }))).toBe(12));
  it('no cronometra lo demás', () => {
    expect(goalMinutes(goal('Leer 10 páginas'))).toBeNull();
    expect(goalMinutes(goal('Correr 5 millas'))).toBeNull();
    expect(goalMinutes(goal('Comer 0 min'))).toBeNull();
    expect(goalMinutes(goal('Tomar agua', { goal_type: 'hydration', auto_track: true }))).toBeNull();
  });
});
