import { describe, expect, it } from 'vitest';
import {
  CAP_RANGE,
  SYSTEM_CARDS,
  createDeckState,
  generateMap,
  isRevealed,
  revealSystem,
  systemPlanets,
  type Spectral,
  type Star,
} from '../src';

const CLASSES: Spectral[] = ['M', 'G', 'K', 'A', 'B'];
const allCards = CLASSES.flatMap((s) => SYSTEM_CARDS[s]);
const allPlanets = allCards.flatMap((c) => c.planets);

describe('system cards', () => {
  it.each([
    ['M', 24, 1],
    ['G', 22, 0],
    ['K', 12, 2],
    ['A', 12, 2],
    ['B', 12, 2],
  ] as const)('%s deck has %i cards and %i empty', (spectral, size, empty) => {
    const cards = SYSTEM_CARDS[spectral];
    expect(cards).toHaveLength(size);
    expect(cards.filter((c) => c.planets.length === 0)).toHaveLength(empty);
    for (const c of cards) expect(c.spectral).toBe(spectral);
  });

  it('gives every card a unique id and 0-3 planets', () => {
    expect(new Set(allCards.map((c) => c.id)).size).toBe(allCards.length);
    for (const c of allCards) expect(c.planets.length).toBeLessThanOrEqual(3);
  });

  it('keeps every cap inside its habitability range', () => {
    for (const p of allPlanets) {
      const [min, max] = CAP_RANGE[p.habitability];
      expect(p.cap).toBeGreaterThanOrEqual(min);
      expect(p.cap).toBeLessThanOrEqual(max);
    }
  });

  it('never makes a Prime world Rich, and keeps Rich near 15% of planets', () => {
    expect(allPlanets.filter((p) => p.rich && p.habitability === 'prime')).toEqual([]);
    const share = allPlanets.filter((p) => p.rich).length / allPlanets.length;
    expect(share).toBeGreaterThan(0.12);
    expect(share).toBeLessThan(0.18);
  });

  it('puts no Prime worlds around B stars and only a couple around M stars', () => {
    const primes = (s: Spectral) =>
      SYSTEM_CARDS[s].flatMap((c) => c.planets).filter((p) => p.habitability === 'prime').length;
    expect(primes('B')).toBe(0);
    expect(primes('M')).toBeLessThanOrEqual(2);
    expect(primes('G')).toBeGreaterThan(primes('K'));
  });
});

describe('deck state', () => {
  const map = generateMap(4, 2024);

  it('shuffles the same way for the same seed and differently for another', () => {
    expect(createDeckState(7)).toEqual(createDeckState(7));
    expect(createDeckState(7).piles.M).not.toEqual(createDeckState(8).piles.M);
  });

  it('draws from the star class deck and keeps the card with the star', () => {
    const star = map.stars[0]!;
    const before = createDeckState(1);
    const after = revealSystem(before, star);
    expect(isRevealed(after, star.id)).toBe(true);
    expect(after.revealed[star.id]).toBe(before.piles[star.spectral][0]);
    expect(after.piles[star.spectral]).toHaveLength(before.piles[star.spectral].length - 1);
    expect(revealSystem(after, star)).toBe(after);
    expect(systemPlanets(after, star.id)).toBeDefined();
    expect(systemPlanets(before, star.id)).toBeUndefined();
  });

  it('never runs out on a default 4-player map', () => {
    let state = createDeckState(3);
    for (const star of map.stars) state = revealSystem(state, star);
    expect(Object.values(state.revealed).every((id) => id !== null)).toBe(true);
  });

  it('treats a star as empty when its deck is exhausted', () => {
    const stars: Star[] = Array.from({ length: 13 }, (_, i) => ({
      id: `x${i}`,
      name: `X${i}`,
      hex: { q: i, r: 0 },
      spectral: 'B',
    }));
    let state = createDeckState(5);
    for (const star of stars) state = revealSystem(state, star);
    expect(state.revealed['x12']).toBeNull();
    expect(systemPlanets(state, 'x12')).toEqual([]);
  });
});
