import { DEFAULT_STANCE, type Fleet, type MoveOrder, type ShipType } from '@driftward/rules';
import { describe, expect, it } from 'vitest';
import { pickShips, withShips } from '../src/orderList';

const fleet = (types: ShipType[]): Fleet => ({
  id: 'f1',
  owner: 0,
  hex: { q: 0, r: 0 },
  ships: types.map((type, i) => ({ id: `s${i}`, type, loaded: false })),
  destination: null,
  route: [],
  stance: DEFAULT_STANCE,
});

describe('pickShips', () => {
  const f = fleet(['scout', 'frigate', 'scout', 'transport', 'transport']);

  it('means the whole fleet when nothing is held back', () => {
    expect(pickShips(f, {})).toBeUndefined();
    expect(pickShips(f, { scout: 2, transport: 2 })).toBeUndefined();
  });

  it('takes the first ships of each type up to the count', () => {
    expect(pickShips(f, { scout: 1, transport: 0 })).toEqual(['s0', 's1']);
  });

  it('sends nothing when every count is zero', () => {
    expect(pickShips(f, { scout: 0, frigate: 0, transport: 0 })).toEqual([]);
  });
});

describe('withShips', () => {
  const move: MoveOrder = { type: 'move', fleet: 'f1', destination: 'altair', via: ['vega'] };

  it('narrows a move to the picked ships and keeps its route', () => {
    expect(withShips(move, ['s0'])).toEqual({ ...move, ships: ['s0'] });
  });

  it('widens a split move back to the whole fleet', () => {
    expect(withShips({ ...move, ships: ['s0'] }, undefined)).toEqual(move);
  });
});
