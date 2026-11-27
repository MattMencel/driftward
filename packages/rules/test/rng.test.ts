import { describe, expect, it } from 'vitest';
import { createRng } from '../src';

describe('rng', () => {
  it('repeats the same sequence for the same seed', () => {
    const a = createRng(42);
    const b = createRng(42);
    for (let i = 0; i < 100; i++) expect(a.next()).toBe(b.next());
  });

  it('gives different sequences for different seeds', () => {
    const a = createRng(1);
    const b = createRng(2);
    const same = Array.from({ length: 20 }, () => a.next() === b.next()).filter(Boolean);
    expect(same.length).toBeLessThan(20);
  });

  it('keeps int() within range', () => {
    const rng = createRng(7);
    for (let i = 0; i < 1000; i++) {
      const n = rng.int(8);
      expect(n).toBeGreaterThanOrEqual(0);
      expect(n).toBeLessThan(8);
    }
  });

  it('shuffles deterministically without losing items', () => {
    const deck = Array.from({ length: 30 }, (_, i) => i);
    const a = createRng(99).shuffle(deck);
    expect(createRng(99).shuffle(deck)).toEqual(a);
    expect([...a].sort((x, y) => x - y)).toEqual(deck);
    expect(deck[0]).toBe(0);
  });
});
