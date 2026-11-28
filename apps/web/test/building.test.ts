import { createGame, type GameView, viewFor } from '@driftward/rules';
import { describe, expect, it } from 'vitest';
import { building } from '../src/building';

const base = viewFor(createGame({ players: 2, seed: 1 }), 0);
const star = base.map.stars[0]!;
const view: GameView = {
  ...base,
  colonies: [
    {
      id: 'c1',
      star: star.id,
      planet: 0,
      owner: 0,
      controller: 0,
      population: 3,
      industry: 1,
      batteries: { defense: 0, heavy: 0, fortress: 0 },
      shield: false,
      lastSeen: 1,
    },
  ],
};

describe('building', () => {
  it('lists the ships each colony is building, leaving out other items', () => {
    expect(
      building(view, [
        { type: 'build', colony: 'c1', items: { transport: 3, industry: 1, freight: 1 } },
      ]),
    ).toEqual([
      {
        colony: 'c1',
        star: star.id,
        name: star.name,
        items: [
          ['transport', 3],
          ['freight', 1],
        ],
      },
    ]);
  });

  it('skips a colony that builds no ships', () => {
    expect(building(view, [{ type: 'build', colony: 'c1', items: { defense: 2 } }])).toEqual([]);
  });
});
