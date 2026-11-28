import { createGame, type GameView, viewFor } from '@driftward/rules';
import { describe, expect, it } from 'vitest';
import { filterPlanets, knownPlanets } from '../src/planets';

const base = viewFor(createGame({ players: 2, seed: 1 }), 0);
const [a, b, c] = base.map.stars;
const view: GameView = {
  ...base,
  systems: {
    [a!.id]: [
      { habitability: 'marginal', cap: 5, rich: false },
      { habitability: 'prime', cap: 10, rich: false },
    ],
    [b!.id]: [{ habitability: 'barren', cap: 0, rich: false }],
  },
  sensed: { [c!.id]: 3 },
  colonies: [
    {
      id: 'c1',
      star: a!.id,
      planet: 0,
      owner: 0,
      controller: 0,
      population: 4,
      industry: 0,
      batteries: { defense: 0, heavy: 0, fortress: 0 },
      shield: false,
      lastSeen: 1,
    },
  ],
};

describe('knownPlanets', () => {
  const rows = knownPlanets(view);

  it('lists own colonies first, then open planets, then unexplored systems', () => {
    expect(rows.map((r) => r.kind === 'planet' && r.controller)).toEqual([0, null, null, false]);
    expect(rows[1]!.kind === 'planet' && rows[1]!.planet.habitability).toBe('prime');
  });

  it('names planets after their star with a numeral', () => {
    expect(rows[0]!.name).toBe(`${a!.name} I`);
  });

  it('shows a sensed system as unexplored with its planet count', () => {
    expect(rows.at(-1)).toMatchObject({ kind: 'unexplored', star: c!.id, count: 3 });
  });
});

describe('filterPlanets', () => {
  const rows = knownPlanets(view);

  it('keeps open planets that can be settled', () => {
    expect(filterPlanets(rows, 'open').map((r) => r.name)).toEqual([`${a!.name} II`]);
  });

  it('keeps only open prime planets', () => {
    expect(filterPlanets(rows, 'prime')).toHaveLength(1);
  });
});
