import { distance, fromOffset, type Hex, hexKey, neighbors, rectangle, toOffset } from './hex';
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
export const MAX_MAP_ATTEMPTS = 1000;

export type SpectralMix = Readonly<Record<Spectral, number>>;

export const DEFAULT_SPECTRAL_MIX: SpectralMix = { M: 2, G: 2, K: 1, A: 1, B: 1 };

const SPECTRAL_ORDER: readonly Spectral[] = ['M', 'G', 'K', 'A', 'B'];

export const spectralCounts = (mix: SpectralMix, total: number): Record<Spectral, number> => {
  const weight = SPECTRAL_ORDER.reduce((sum, s) => sum + mix[s], 0);
  const exact = SPECTRAL_ORDER.map((s) => (mix[s] / weight) * total);
  const counts = exact.map(Math.floor);
  const byRemainder = SPECTRAL_ORDER.map((_, i) => i).sort(
    (a, b) => exact[b]! - counts[b]! - (exact[a]! - counts[a]!) || a - b,
  );
  let left = total - counts.reduce((sum, n) => sum + n, 0);
  for (const i of byRemainder) {
    if (left-- <= 0) break;
    counts[i]!++;
  }
  return Object.fromEntries(SPECTRAL_ORDER.map((s, i) => [s, counts[i]!])) as Record<
    Spectral,
    number
  >;
};

export interface MapOptions {
  readonly spectralMix?: SpectralMix;
}

const entryHexes = (players: PlayerCount, cols: number, rows: number): Hex[] => {
  const tl = fromOffset(0, 0);
  const tr = fromOffset(cols - 1, 0);
  const bl = fromOffset(0, rows - 1);
  const br = fromOffset(cols - 1, rows - 1);
  if (players === 2) return [tl, br];
  if (players === 3) return [tl, tr, fromOffset(Math.floor(cols / 2), rows - 1)];
  return [tl, tr, br, bl];
};

export const inBounds = (h: Hex, cols: number, rows: number): boolean => {
  const { col, row } = toOffset(h);
  return col >= 0 && col < cols && row >= 0 && row < rows;
};

const growNebulae = (
  rng: Rng,
  players: PlayerCount,
  cols: number,
  rows: number,
  entries: Hex[],
): Hex[][] => {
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
      if (inBlob.has(key) || taken.has(key) || !inBounds(next, cols, rows) || !clear(next))
        continue;
      if (neighbors(next).some((n) => taken.has(hexKey(n)))) continue;
      blob.push(next);
      inBlob.add(key);
    }
    for (const h of blob) taken.add(hexKey(h));
    nebulae.push(blob);
  }
  return nebulae;
};

const placeStars = (
  rng: Rng,
  cols: number,
  rows: number,
  entries: Hex[],
  nebulae: Hex[][],
  mix: SpectralMix,
): Star[] => {
  const target = Math.round((cols * rows) / HEXES_PER_STAR);
  const counts = spectralCounts(mix, target);
  const entryKeys = new Set(entries.map(hexKey));
  const nebulaKeys = new Set(nebulae.flat().map(hexKey));
  const spots: Hex[] = [];
  let inNebula = 0;
  for (const h of rng.shuffle(rectangle(cols, rows))) {
    if (spots.length >= target) break;
    if (entryKeys.has(hexKey(h))) continue;
    if (spots.some((s) => distance(s, h) < MIN_STAR_SPACING)) continue;
    if (nebulaKeys.has(hexKey(h))) {
      if (inNebula >= counts.B) continue;
      inNebula++;
    }
    spots.push(h);
  }
  const rest = rng.shuffle(
    SPECTRAL_ORDER.flatMap((s) =>
      Array<Spectral>(s === 'B' ? counts.B - inNebula : counts[s]).fill(s),
    ),
  );
  const names = new Set<string>();
  return spots.map((hex, i) => {
    let name = starName(rng);
    while (names.has(name)) name = starName(rng);
    names.add(name);
    const spectral = nebulaKeys.has(hexKey(hex)) ? 'B' : rest.shift()!;
    return { id: `s${i}`, name, hex, spectral };
  });
};

export const homeStarCounts = (map: GalaxyMap): number[] =>
  map.entries.map((e) => map.stars.filter((s) => distance(s.hex, e) <= HOME_RADIUS).length);

const isFair = (map: GalaxyMap): boolean => {
  const counts = homeStarCounts(map);
  return (
    Math.min(...counts) >= MIN_HOME_STARS &&
    Math.max(...counts) - Math.min(...counts) <= MAX_HOME_STAR_SPREAD
  );
};

export const generateMap = (
  players: PlayerCount,
  seed: number,
  options: MapOptions = {},
): GalaxyMap => {
  const mix = options.spectralMix ?? DEFAULT_SPECTRAL_MIX;
  const { cols, rows } = MAP_SIZE[players];
  const entries = entryHexes(players, cols, rows);
  // Reduce to 32 bits first: adding the offset to a huge seed is lost to rounding,
  // so every attempt would reroll the same map.
  const base = seed >>> 0;
  for (let attempt = 0; attempt < MAX_MAP_ATTEMPTS; attempt++) {
    const rng = createRng(base + attempt * 0x9e3779b1);
    const nebulae = growNebulae(rng, players, cols, rows, entries);
    const stars = placeStars(rng, cols, rows, entries, nebulae, mix);
    const map: GalaxyMap = { seed, cols, rows, stars, nebulae, entries };
    if (isFair(map)) return map;
  }
  throw new Error(`No fair map found for seed ${seed} after ${MAX_MAP_ATTEMPTS} attempts`);
};
