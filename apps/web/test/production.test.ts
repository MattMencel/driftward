import { createGame, type GameView, viewFor } from '@driftward/rules';
import { describe, expect, it } from 'vitest';
import { budgets, nextProductionTurn, unspent } from '../src/production';

describe('nextProductionTurn', () => {
  it('finds the next turn divisible by four', () => {
    expect(nextProductionTurn(1, 44)).toBe(4);
    expect(nextProductionTurn(4, 44)).toBe(8);
  });

  it('is null once no production turn is left before the end', () => {
    expect(nextProductionTurn(40, 44)).toBeNull();
  });
});

describe('budgets', () => {
  const base = viewFor(createGame({ players: 2, seed: 1 }), 0);
  const star = base.map.stars[0]!.id;
  const view: GameView = {
    ...base,
    systems: { ...base.systems, [star]: [{ habitability: 'prime', cap: 10, rich: false }] },
    colonies: [
      {
        id: 'c1',
        star,
        planet: 0,
        owner: 0,
        controller: 0,
        population: 5,
        industry: 2,
        batteries: { defense: 0, heavy: 0, fortress: 0 },
        shield: false,
        lastSeen: 1,
      },
    ],
  };

  it('counts build items at their price and research points as spent', () => {
    const [b] = budgets(view, [
      { type: 'build', colony: 'c1', items: { frigate: 1 }, research: { ionDrive: 2 } },
    ]);
    expect(b!.spent).toBe(8);
    expect(unspent([b!])).toBe(b!.output - 8);
  });

  it('treats a colony with no build order as entirely unspent', () => {
    const all = budgets(view, []);
    expect(unspent(all)).toBe(all[0]!.output);
  });
});
