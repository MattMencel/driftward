import { describe, expect, it } from 'vitest';
import {
  DEFAULT_SPECTRAL_MIX,
  distance,
  generateMap,
  HEXES_PER_STAR,
  hexKey,
  homeStarCounts,
  MAP_SIZE,
  MAX_HOME_STAR_SPREAD,
  MIN_HOME_STARS,
  MIN_STAR_SPACING,
  NEBULA_CLEARANCE,
  type PlayerCount,
  spectralCounts,
  toOffset,
} from '../src';

const PLAYERS: PlayerCount[] = [2, 3, 4];
const SEEDS = Array.from({ length: 25 }, (_, i) => i * 7919 + 1);

describe.each(PLAYERS)('generateMap for %i players', (players) => {
  it('is deterministic for a seed', () => {
    expect(generateMap(players, 1234)).toEqual(generateMap(players, 1234));
  });

  it('differs between seeds', () => {
    const a = generateMap(players, 1).stars.map((s) => hexKey(s.hex));
    const b = generateMap(players, 2).stars.map((s) => hexKey(s.hex));
    expect(a).not.toEqual(b);
  });

  it.each([1e30, 1e300, Number.NaN])('finds a fair map for the extreme seed %d', (seed) => {
    const counts = homeStarCounts(generateMap(players, seed));
    expect(Math.min(...counts)).toBeGreaterThanOrEqual(MIN_HOME_STARS);
    expect(Math.max(...counts) - Math.min(...counts)).toBeLessThanOrEqual(MAX_HOME_STAR_SPREAD);
  });

  it.each(SEEDS)('produces a valid, fair map for seed %i', (seed) => {
    const map = generateMap(players, seed);
    const { cols, rows } = MAP_SIZE[players];
    expect(map.entries).toHaveLength(players);
    expect(map.stars.length).toBe(Math.round((cols * rows) / HEXES_PER_STAR));

    for (const s of map.stars) {
      const { col, row } = toOffset(s.hex);
      expect(col).toBeGreaterThanOrEqual(0);
      expect(col).toBeLessThan(cols);
      expect(row).toBeGreaterThanOrEqual(0);
      expect(row).toBeLessThan(rows);
    }
    for (let i = 0; i < map.stars.length; i++) {
      for (let j = i + 1; j < map.stars.length; j++) {
        expect(distance(map.stars[i]!.hex, map.stars[j]!.hex)).toBeGreaterThanOrEqual(
          MIN_STAR_SPACING,
        );
      }
    }
    expect(new Set(map.stars.map((s) => s.name)).size).toBe(map.stars.length);

    const nebulaHexes = map.nebulae.flat();
    expect(map.nebulae.length).toBe(3 + players);
    expect(new Set(nebulaHexes.map(hexKey)).size).toBe(nebulaHexes.length);
    for (const h of nebulaHexes) {
      for (const e of map.entries) expect(distance(h, e)).toBeGreaterThan(NEBULA_CLEARANCE);
    }

    const nebulaKeys = new Set(nebulaHexes.map(hexKey));
    for (const s of map.stars) if (nebulaKeys.has(hexKey(s.hex))) expect(s.spectral).toBe('B');

    const counts = homeStarCounts(map);
    expect(Math.min(...counts)).toBeGreaterThanOrEqual(MIN_HOME_STARS);
    expect(Math.max(...counts) - Math.min(...counts)).toBeLessThanOrEqual(MAX_HOME_STAR_SPREAD);
  });
});

const countClasses = (players: PlayerCount, seed: number, mix = DEFAULT_SPECTRAL_MIX) => {
  const counts: Record<string, number> = { M: 0, G: 0, K: 0, A: 0, B: 0 };
  for (const s of generateMap(players, seed, { spectralMix: mix }).stars) counts[s.spectral]!++;
  return counts;
};

describe('spectral mix', () => {
  it.each([
    [2, { M: 9, G: 9, K: 5, A: 4, B: 4 }],
    [3, { M: 12, G: 12, K: 6, A: 6, B: 6 }],
    [4, { M: 16, G: 15, K: 8, A: 8, B: 8 }],
  ] as const)('gives every %i-player map the same default mix', (players, expected) => {
    for (const seed of SEEDS) expect(countClasses(players, seed)).toEqual(expected);
  });

  it('honours a custom mix', () => {
    const mix = { M: 1, G: 0, K: 0, A: 0, B: 1 };
    expect(countClasses(4, 5, mix)).toEqual({ M: 28, G: 0, K: 0, A: 0, B: 27 });
  });

  it('apportions counts that always add up to the total', () => {
    for (let total = 0; total < 80; total++) {
      const counts = spectralCounts({ M: 3, G: 2, K: 2, A: 1, B: 1 }, total);
      expect(Object.values(counts).reduce((a, b) => a + b, 0)).toBe(total);
    }
  });
});
