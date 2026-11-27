import { describe, expect, it } from 'vitest';
import {
  HEXES_PER_STAR,
  MAP_SIZE,
  MAX_HOME_STAR_SPREAD,
  MIN_HOME_STARS,
  MIN_STAR_SPACING,
  NEBULA_CLEARANCE,
  distance,
  generateMap,
  hexKey,
  homeStarCounts,
  toOffset,
  type PlayerCount,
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
        expect(distance(map.stars[i]!.hex, map.stars[j]!.hex)).toBeGreaterThanOrEqual(MIN_STAR_SPACING);
      }
    }
    expect(new Set(map.stars.map((s) => s.name)).size).toBe(map.stars.length);

    const nebulaHexes = map.nebulae.flat();
    expect(map.nebulae.length).toBe(3 + players);
    expect(new Set(nebulaHexes.map(hexKey)).size).toBe(nebulaHexes.length);
    for (const h of nebulaHexes) {
      for (const e of map.entries) expect(distance(h, e)).toBeGreaterThan(NEBULA_CLEARANCE);
    }

    const counts = homeStarCounts(map);
    expect(Math.min(...counts)).toBeGreaterThanOrEqual(MIN_HOME_STARS);
    expect(Math.max(...counts) - Math.min(...counts)).toBeLessThanOrEqual(MAX_HOME_STAR_SPREAD);
  });
});
