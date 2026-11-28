import { DEFAULT_STANCE, type Fleet, type Order, type ShipType } from '@driftward/rules';
import { describe, expect, it } from 'vitest';
import { pickShips, withoutSplit } from '../src/orderList';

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

  it('takes nothing until a count is set', () => {
    expect(pickShips(f, {})).toEqual([]);
  });

  it('takes the first ships of each type up to the count', () => {
    expect(pickShips(f, { scout: 1, transport: 1 })).toEqual(['s0', 's3']);
  });
});

describe('withoutSplit', () => {
  it('drops the split and every order for the new fleet and its own splits', () => {
    const orders: Order[] = [
      { type: 'split', fleet: 'f1', ships: ['s0', 's1'], as: 'f1+1' },
      { type: 'split', fleet: 'f1+1', ships: ['s1'], as: 'f1+1+1' },
      { type: 'move', fleet: 'f1+1+1', destination: 'altair' },
      { type: 'merge', fleets: ['f2', 'f1+1'] },
      { type: 'hold', fleet: 'f1' },
    ];
    expect(withoutSplit(orders, 'f1+1')).toEqual([{ type: 'hold', fleet: 'f1' }]);
  });
});
