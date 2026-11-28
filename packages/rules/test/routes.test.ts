import { describe, expect, it } from 'vitest';
import {
  distance,
  generateMap,
  hexKey,
  nebulaSet,
  planLeg,
  planRoute,
  stepsThisTurn,
} from '../src';

const map = generateMap(4, 31337);
const nebula = nebulaSet(map);
const open = map.stars.filter((s) => !nebula.has(hexKey(s.hex)));

describe('routes', () => {
  it('takes a straight line through open space', () => {
    const clearMap = { ...map, nebulae: [] };
    for (const [a, b] of [
      [open[0]!, open[1]!],
      [open[6]!, open[9]!],
    ] as const) {
      const leg = planLeg(clearMap, a.hex, b.hex, { speed: 2 })!;
      expect(leg[leg.length - 1]).toEqual(b.hex);
      expect(leg).toHaveLength(distance(a.hex, b.hex));
    }
  });

  it('steps one hex at a time and is adjacent throughout', () => {
    const route = planRoute(map, open[2]!.hex, [open[3]!.hex, open[4]!.hex], { speed: 2 })!;
    let at = open[2]!.hex;
    for (const h of route) {
      expect(distance(at, h)).toBe(1);
      at = h;
    }
    expect(at).toEqual(open[4]!.hex);
  });

  it('respects the allowed area', () => {
    const [a, b] = [open[0]!, open[5]!];
    expect(planLeg(map, a.hex, b.hex, { speed: 2, allowed: () => false })).toBeNull();
  });

  it('ends a turn on entering a nebula, and allows leaving one at full speed', () => {
    const cloud = map.nebulae[0]!;
    const inside = cloud[0]!;
    const route = [inside, { q: inside.q + 1, r: inside.r }];
    expect(stepsThisTurn(route, 3, nebula)).toBe(1);
    const outside = [{ q: -99, r: 0 }, inside];
    expect(stepsThisTurn(outside, 3, nebula)).toBe(1);
    expect(
      stepsThisTurn(
        [
          { q: -99, r: 0 },
          { q: -98, r: 0 },
          { q: -97, r: 0 },
        ],
        2,
        nebula,
      ),
    ).toBe(2);
  });
});
