import { describe, expect, it } from 'vitest';
import { distance, fromOffset, hex, hexKey, neighbors, rectangle, toOffset } from '../src';

describe('hex', () => {
  it('has six neighbours, each one hex away', () => {
    const centre = hex(3, -2);
    const around = neighbors(centre);
    expect(new Set(around.map(hexKey)).size).toBe(6);
    for (const n of around) expect(distance(centre, n)).toBe(1);
  });

  it('measures distance along the grid', () => {
    expect(distance(hex(0, 0), hex(0, 0))).toBe(0);
    expect(distance(hex(0, 0), hex(3, 0))).toBe(3);
    expect(distance(hex(0, 0), hex(2, -5))).toBe(5);
    expect(distance(hex(-2, 1), hex(2, -1))).toBe(4);
  });

  it('round-trips offset coordinates', () => {
    for (let row = 0; row < 6; row++) {
      for (let col = 0; col < 6; col++)
        expect(toOffset(fromOffset(col, row))).toEqual({ col, row });
    }
  });

  it('builds a rectangular map of unique hexes', () => {
    const map = rectangle(24, 18);
    expect(map).toHaveLength(24 * 18);
    expect(new Set(map.map(hexKey)).size).toBe(24 * 18);
  });
});
