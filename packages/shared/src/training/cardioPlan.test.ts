import { describe, expect, it } from 'vitest';
import {
  cardioDepth, cardioTotals, createCardioRepeat, createCardioStep, createDefaultCardioPlan, describeCardioNode,
  expandCardioPlan, formatCardioTime, moveCardioNode, parseCardioPlan, parsePace, relocateCardioNode, summarizeCardioPlan,
  type CardioPlan,
  averagePace,
} from './cardioPlan';
import {
  buildCardioResult, cardioSessionElapsedMs, completedCardioMeters, createCardioSession, lapCardioSession, pauseCardioSession,
  previousCardioStep, resumeCardioSession, skipCardioStep, suggestedCardioMeters, tickCardioSession, upcomingCardioTransitions,
} from './cardioSession';

/** 10' suave + 4 sprints 80 m / 40"; 4 × 6 × 100 m Z5 / 90"; 4' entre rondas. */
function speedDay(): CardioPlan {
  return {
    version: 1, sport: 'run', goalMeters: null,
    steps: [
      createCardioStep('warmup', { duration: { type: 'time', seconds: 600 } }),
      createCardioRepeat(4, [
        createCardioStep('work', { duration: { type: 'distance', meters: 80 }, note: 'Sprint' }),
        createCardioStep('rest', { duration: { type: 'time', seconds: 40 } }),
      ]),
      createCardioRepeat(4, [
        createCardioRepeat(6, [
          createCardioStep('work', { duration: { type: 'distance', meters: 100 }, target: { type: 'zone', zone: 5 } }),
          createCardioStep('rest', { duration: { type: 'time', seconds: 90 } }),
        ], true),
        createCardioStep('rest', { duration: { type: 'time', seconds: 240 } }),
      ], true),
    ],
  };
}

describe('plan de cardio', () => {
  it('despliega ciclos anidados y saltea la última pausa', () => {
    const segs = expandCardioPlan(speedDay());
    // 1 + 4×2 + 4×(6×2−1) + 3 pausas largas
    expect(segs).toHaveLength(1 + 8 + 44 + 3);
    expect(segs[segs.length - 1]).toMatchObject({ kind: 'work', reps: [{ current: 4, total: 4 }, { current: 6, total: 6 }] });
    expect(new Set(segs.map((s) => s.key)).size).toBe(segs.length);
  });

  it('suma tiempos y distancias', () => {
    const t = cardioTotals(speedDay());
    expect(t.meters).toBe(4 * 80 + 24 * 100);
    expect(t.timedSeconds).toBe(600 + 4 * 40 + 20 * 90 + 3 * 240);
    expect(t.openSteps).toBe(0);
    expect(t.estimatedSeconds).toBeGreaterThan(t.timedSeconds);
  });

  it('usa el objetivo total cuando hay pasos libres', () => {
    const plan: CardioPlan = { version: 1, sport: 'run', goalMeters: 12000, steps: [createCardioStep('work', { duration: { type: 'open' } })] };
    expect(summarizeCardioPlan(plan)).toBe("12 km · ~1 h 12'");
    // El calentamiento va por tiempo: la suma de los piques no es la distancia de la sesión.
    expect(cardioTotals(speedDay()).totalMeters).toBeNull();
    expect(summarizeCardioPlan(speedDay())).toMatch(/^~/);
    expect(cardioTotals({ ...plan, goalMeters: null }).estimatedSeconds).toBeNull();
    expect(summarizeCardioPlan({ ...plan, goalMeters: null })).toBe('1 paso');
  });

  it('sobrevive a JSON inválido y es estable al releer', () => {
    expect(parseCardioPlan(null)).toBeNull();
    expect(parseCardioPlan([])).toBeNull();
    expect(parseCardioPlan({ sport: 'run' })).toBeNull();
    const dirty = parseCardioPlan({ sport: 'x', steps: [null, 3, { type: 'step', kind: 'zzz', duration: { type: 'time', seconds: 'a' }, target: { type: 'zone', zone: 9 } }, { type: 'repeat', times: 500, steps: 'no' }] });
    expect(dirty?.sport).toBe('run');
    expect(dirty?.steps[0]).toMatchObject({ kind: 'work', duration: { type: 'open' }, target: { type: 'zone', zone: 5 } });
    expect(dirty?.steps[1]).toMatchObject({ times: 99, steps: [] });
    const plan = speedDay();
    expect(parseCardioPlan(JSON.parse(JSON.stringify(plan)))).toEqual(plan);
  });

  it('limita la anidación y la cantidad de pasos', () => {
    let node: unknown = { type: 'step', kind: 'work', duration: { type: 'open' } };
    for (let i = 0; i < 6; i += 1) node = { type: 'repeat', times: 99, steps: [node, { type: 'step', kind: 'rest', duration: { type: 'open' } }] };
    const plan = parseCardioPlan({ sport: 'run', steps: [node] })!;
    expect(cardioDepth(plan.steps)).toBeLessThanOrEqual(3);
    expect(expandCardioPlan(plan).length).toBeLessThanOrEqual(1000);
  });

  it('reordena y mueve entre ciclos sin perder pasos', () => {
    const plan = createDefaultCardioPlan();
    const [a, b, c] = plan.steps;
    expect(moveCardioNode(plan.steps, b!.id, -1).map((n) => n.id)).toEqual([b!.id, a!.id, c!.id]);
    expect(moveCardioNode(plan.steps, a!.id, -1)).toBe(plan.steps);
    const rep = createCardioRepeat(3, []);
    const nodes = [...plan.steps, rep];
    const moved = relocateCardioNode(nodes, b!.id, rep.id, 'inside');
    expect(moved).toHaveLength(3);
    expect(moved[2]).toMatchObject({ steps: [{ id: b!.id }] });
    // Un ciclo no puede caer dentro de sí mismo.
    const inner = createCardioStep('work');
    const outer = createCardioRepeat(2, [inner]);
    expect(relocateCardioNode([outer], outer.id, inner.id, 'after')).toEqual([outer]);
  });

  it('formatea', () => {
    expect([40, 90, 600, 4200].map(formatCardioTime)).toEqual(['40"', '1\'30"', "10'", "1 h 10'"]);
    expect(parsePace('5:30')).toBe(330);
    expect(parsePace('5:75')).toBeNull();
    expect(describeCardioNode(speedDay().steps[2]!, 'run')).toBe('4 × (6 × (100 m Correr Z5 + 1\'30" Descanso) + 4\' Descanso)');
  });
});

describe('ritmo medio', () => {
  it('usa la unidad de cada deporte', () => {
    expect(averagePace(1500, 5, 'km', 'Correr')).toBe('5:00 /km');
    expect(averagePace(4800, 32.5, 'km', 'Bici')).toBe('24,4 km/h');
    expect(averagePace(1200, 1, 'km', 'Natación')).toBe('2:00 /100 m');
    expect(averagePace(1440, 3, 'mi', 'Correr')).toBe('8:00 /mi');
    expect(averagePace(1500, 0, 'km', 'Correr')).toBeNull();
  });
});

describe('sesión de cardio', () => {
  const segs = expandCardioPlan({
    steps: [
      createCardioStep('warmup', { duration: { type: 'time', seconds: 60 } }),
      createCardioStep('rest', { duration: { type: 'time', seconds: 30 } }),
      createCardioStep('work', { duration: { type: 'distance', meters: 400 } }),
      createCardioStep('cooldown', { duration: { type: 'open' } }),
    ],
  });

  it('avanza sola por tiempo y frena en la distancia, aunque la app haya dormido', () => {
    let s = createCardioSession('w', 't', 0);
    s = tickCardioSession(s, segs, 59_999);
    expect(s.index).toBe(0);
    s = tickCardioSession(s, segs, 500_000);
    expect(s.index).toBe(2);
    expect(s.stepStartedAt).toBe(90_000);
    s = lapCardioSession(s, segs, 190_000);
    expect(s.actual).toEqual([60, 30, 100]);
    s = lapCardioSession(s, segs, 250_000);
    expect(s.finishedAt).toBe(250_000);
    const r = buildCardioResult(s, segs, 'run', 999_999);
    expect(r).toMatchObject({ completedSteps: 4, totalSteps: 4 });
    expect(completedCardioMeters(r)).toBe(400);
    expect(cardioSessionElapsedMs(s, 999_999)).toBe(250_000);
  });

  it('la pausa congela el reloj', () => {
    let s = pauseCardioSession(createCardioSession('w', 't', 0), 10_000);
    expect(tickCardioSession(s, segs, 900_000)).toBe(s);
    s = resumeCardioSession(s, 110_000);
    expect(cardioSessionElapsedMs(s, 120_000)).toBe(20_000);
    expect(tickCardioSession(s, segs, 159_999).index).toBe(0);
    expect(tickCardioSession(s, segs, 160_000).index).toBe(1);
  });

  it('saltear no cuenta como hecho y volver atrás borra el registro', () => {
    let s = skipCardioStep(createCardioSession('w', 't', 0), segs, 5_000);
    expect(buildCardioResult(s, segs, 'run', 6_000).completedSteps).toBe(0);
    s = previousCardioStep(s, 8_000);
    expect(s).toMatchObject({ index: 0, actual: [], stepStartedAt: 8_000 });
  });

  it('al frenar antes, el paso a medias queda con su tiempo pero no suma distancia', () => {
    const s = tickCardioSession(createCardioSession('w', 't', 0), segs, 95_000);
    const r = buildCardioResult(s, segs, 'run', 100_000);
    expect(r.completedSteps).toBe(2);
    expect(r.steps[2]!.seconds).toBe(10);
    expect(completedCardioMeters(r)).toBe(0);
  });

  it('solo sugiere una distancia cuando el plan la define', () => {
    const only = expandCardioPlan({ steps: [createCardioStep('work', { duration: { type: 'distance', meters: 400 } }), createCardioStep('rest')] });
    let s = lapCardioSession(createCardioSession('w', 't', 0), only, 90_000);
    s = tickCardioSession(s, only, 999_000);
    expect(suggestedCardioMeters(buildCardioResult(s, only, 'run', 0), null)).toBe(400);
    const mixed = lapCardioSession(lapCardioSession(tickCardioSession(createCardioSession('w', 't', 0), segs, 95_000), segs, 190_000), segs, 250_000);
    const r = buildCardioResult(mixed, segs, 'run', 0);
    expect(suggestedCardioMeters(r, null)).toBeNull();
    expect(suggestedCardioMeters(r, 12_000)).toBe(12_000);
    expect(suggestedCardioMeters({ ...r, completedSteps: 0 }, 12_000)).toBeNull();
  });

  it('programa los avisos solo hasta el próximo paso manual', () => {
    const s = createCardioSession('w', 't', 0);
    expect(upcomingCardioTransitions(s, segs)).toEqual([{ at: 60_000, nextIndex: 1 }, { at: 90_000, nextIndex: 2 }]);
    expect(upcomingCardioTransitions(pauseCardioSession(s, 1), segs)).toEqual([]);
  });
});
