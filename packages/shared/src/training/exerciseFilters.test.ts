import { describe, expect, it } from 'vitest';
import { equipmentKind, equipmentTag, matchesSearch, muscleName } from './exerciseFilters';

describe('matchesSearch', () => {
  it('no distingue tildes, mayúsculas ni orden', () => {
    expect(matchesSearch('mexico', 'México')).toBe(true);
    expect(matchesSearch('Córdoba ', 'Cordoba')).toBe(true);
    expect(matchesSearch('pollo pechuga', 'Pechuga de pollo', null)).toBe(true);
    expect(matchesSearch('', 'Algo')).toBe(true);
    expect(matchesSearch('pollo asado', 'Pechuga de pollo')).toBe(false);
  });
});

describe('muscleName', () => {
  it('traduce los valores del catálogo, estén en español o en inglés', () => {
    expect(muscleName('Biceps', 'es')).toBe('Bíceps');
    expect(muscleName('glutes', 'es')).toBe('Glúteos');
    expect(muscleName('Quads', 'es')).toBe('Cuádriceps');
    expect(muscleName('middle back', 'en')).toBe('Upper back');
    expect(muscleName('Serratus anterior', 'es')).toBe('Serrato');
  });
  it('deja igual lo que no conoce', () => expect(muscleName('Otro músculo', 'es')).toBe('Otro músculo'));
});

describe('equipmentKind', () => {
  it('respeta lo que eligió el entrenador aunque el nombre diga otra cosa', () => {
    expect(equipmentKind([equipmentTag('other')], 'Press (con mancuernas)')).toBe('other');
    expect(equipmentKind([equipmentTag('none')], 'Sentadilla con barra')).toBe('none');
    expect(equipmentKind(['dumbbell'], 'Press')).toBe('dumbbell');
  });
});
