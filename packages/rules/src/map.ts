import { distance, fromOffset, hexKey, neighbors, rectangle, toOffset, type Hex } from './hex';
import { starName } from './names';
import { createRng, type Rng } from './rng';

export type PlayerCount = 2 | 3 | 4;

export type Spectral = 'B' | 'A' | 'G' | 'K' | 'M';

export interface Star {
  readonly id: string;
  readonly name: string;
  readonly hex: Hex;
  readonly spectral: Spectral;
}

export interface GalaxyMap {
  readonly seed: number;
  readonly cols: number;
  readonly rows: number;
  readonly stars: readonly Star[];
  readonly nebulae: readonly (readonly Hex[])[];
  readonly entries: readonly Hex[];
}

export const MAP_SIZE: Record<PlayerCount, { cols: number; rows: number }> = {
  2: { cols: 24, rows: 18 },
  3: { cols: 28, rows: 21 },
  4: { cols: 32, rows: 24 },
};

export const HEXES_PER_STAR = 14;
export const MIN_STAR_SPACING = 2;
export const HOME_RADIUS = 8;
export const MIN_HOME_STARS = 4;
export const MAX_HOME_STAR_SPREAD = 1;
export const NEBULA_CLEARANCE = 3;

const SPECTRAL_WEIGHTS: readonly [Spectral, number][] = [
  ['M', 30],
  ['K', 25],
  ['G', 20],
  ['A', 15],
  ['B', 10],
];

const pickSpectral = (rng: Rng): Spectral => {
  const total = SPECTRAL_WEIGHTS.reduce((sum, [, w]) => sum + w, 0);
  let roll = rng.int(total);
  for (const [s, w] of SPECTRAL_WEIGHTS) {
    if (roll < w) return s;
    roll -= w;
  }
  return 'M';
};

const entryHexes = (players: PlayerCount, cols: number, rows: number): Hex[] => {
  const tl = fromOffset(0, 0);
  const tr = fromOffset(cols - 1, 0);
  const bl = fromOffset(0, rows - 1);
  const br = fromOffset(cols - 1, rows - 1);
  if (players === 2) return [tl, br];
  if (players === 3) return [tl, tr, fromOffset(Math.floor(cols / 2), rows - 1)];
  return [tl, tr, br, bl];
};

const inBounds = (h: Hex, cols: number, rows: number): boolean => {
  const { col, row } = toOffset(h);
  return col >= 0 && col < cols && row >= 0 && row < rows;
};

const growNebulae = (rng: Rng, players: PlayerCount, cols: number, rows: number, entries: Hex[]): Hex[][] => {
  const clear = (h: Hex) => entries.every((e) => distance(e, h) > NEBULA_CLEARANCE);
  const taken = new Set<string>();
  const cells = rectangle(cols, rows).filter(clear);
  const nebulae: Hex[][] = [];
  const count = 3 + players;
  for (let attempt = 0; nebulae.length < count && attempt < count * 20; attempt++) {
    const seed = cells[rng.int(cells.length)]!;
    if (taken.has(hexKey(seed)) || neighbors(seed).some((n) => taken.has(hexKey(n)))) continue;
    const size = 5 + rng.int(6);
    const blob: Hex[] = [seed];
    const inBlob = new Set([hexKey(seed)]);
    for (let tries = 0; blob.length < size && tries < size * 10; tries++) {
      const from = blob[rng.int(blob.length)]!;
      const next = neighbors(from)[rng.int(6)]!;
      const key = hexKey(next);
      if (inBlob.has(key) || taken.has(key) || !inBounds(next, cols, rows) || !clear(next)) continue;
      if (neighbors(next).some((n) => taken.has(hexKey(n)))) continue;
      blob.push(next);
      inBlob.add(key);
    }
    for (const h of blob) taken.add(hexKey(h));
    nebulae.push(blob);
  }
  return nebulae;
};

const placeStars = (rng: Rng, cols: number, rows: number, entries: Hex[]): Star[] => {
  const target = Math.round((cols * rows) / HEXES_PER_STAR);
  const entryKeys = new Set(entries.map(hexKey));
  const stars: Star[] = [];
  const names = new Set<string>();
  for (const h of rng.shuffle(rectangle(cols, rows))) {
    if (stars.length >= target) break;
    if (entryKeys.has(hexKey(h))) continue;
    if (stars.some((s) => distance(s.hex, h) < MIN_STAR_SPACING)) continue;
    let name = starName(rng);
    while (names.has(name)) name = starName(rng);
    names.add(name);
    stars.push({ id: `s${stars.length}`, name, hex: h, spectral: pickSpectral(rng) });
  }
  return stars;
};

export const homeStarCounts = (map: GalaxyMap): number[] =>
  map.entries.map((e) => map.stars.filter((s) => distance(s.hex, e) <= HOME_RADIUS).length);

const isFair = (map: GalaxyMap): boolean => {
  const counts = homeStarCounts(map);
  return Math.min(...counts) >= MIN_HOME_STARS && Math.max(...counts) - Math.min(...counts) <= MAX_HOME_STAR_SPREAD;
};

export const generateMap = (players: PlayerCount, seed: number): GalaxyMap => {
  const { cols, rows } = MAP_SIZE[players];
  const entries = entryHexes(players, cols, rows);
  for (let attempt = 0; ; attempt++) {
    const rng = createRng(seed + attempt * 0x9e3779b1);
    const nebulae = growNebulae(rng, players, cols, rows, entries);
    const stars = placeStars(rng, cols, rows, entries);
    const map: GalaxyMap = { seed, cols, rows, stars, nebulae, entries };
    if (isFair(map)) return map;
  }
};
