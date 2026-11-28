import { createGame, type Fleet, type GameView, ownFleets, viewFor } from '@driftward/rules';
import { describe, expect, it } from 'vitest';
import { byStatus, enemyNear, fleetStatus, WAKE_RANGE } from '../src/fleetStatus';

const view = viewFor(createGame({ players: 2, seed: 1 }), 0);
const star = view.map.stars[0]!;
const at = (id: string): Fleet => ({ ...ownFleets(view)[0]!, id, hex: star.hex, route: [] });
const none = { asleep: new Set<string>(), woken: new Set<string>() };

describe('fleetStatus', () => {
  it('marks a fleet at a star with no orders as needing orders', () => {
    expect(fleetStatus(view, at('f1'), [], none).kind).toBe('idle');
  });

  it('shows a move order as the destination', () => {
    const s = fleetStatus(
      view,
      at('f1'),
      [{ type: 'move', fleet: 'f1', destination: star.id }],
      none,
    );
    expect(s).toEqual({ kind: 'ordered', text: `→ ${star.name}` });
  });

  it('counts a continuing route as having orders', () => {
    expect(fleetStatus(view, { ...at('f1'), route: [star.hex] }, [], none).kind).toBe('route');
  });

  it('keeps a sleeping fleet asleep until it is woken', () => {
    const asleep = new Set(['f1']);
    expect(fleetStatus(view, at('f1'), [], { asleep, woken: new Set() }).kind).toBe('asleep');
    expect(fleetStatus(view, at('f1'), [], { asleep, woken: new Set(['f1']) }).kind).toBe('woken');
  });
});

describe('byStatus', () => {
  it('puts fleets needing orders first and sleeping fleets last', () => {
    const fleets = [at('a'), at('b'), at('c')];
    const sleep = { asleep: new Set(['a']), woken: new Set<string>() };
    const orders = [{ type: 'move' as const, fleet: 'b', destination: star.id }];
    const sorted = byStatus(fleets, (f) => fleetStatus(view, f, orders, sleep));
    expect(sorted.map((f) => f.id)).toEqual(['c', 'b', 'a']);
  });
});

describe('enemyNear', () => {
  it(`spots an enemy fleet within ${WAKE_RANGE} hexes`, () => {
    const enemy = { ...ownFleets(view)[0]!, owner: 1, ships: null, size: 'small' as const };
    const near: GameView = { ...view, fleets: [{ ...enemy, hex: star.hex }] };
    expect(enemyNear(near, { hex: star.hex })).toBe(true);
    expect(enemyNear(view, { hex: star.hex })).toBe(false);
  });
});
