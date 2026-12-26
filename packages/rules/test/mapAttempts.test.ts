import { expect, it, vi } from 'vitest';
import { generateMap, MAX_MAP_ATTEMPTS } from '../src';

vi.mock('../src/rng', async (importActual) => {
  const actual = await importActual<typeof import('../src/rng')>();
  return { ...actual, createRng: () => actual.createRng(1) };
});

it('gives up when no attempt produces a fair map', () => {
  expect(() => generateMap(4, 7)).toThrow(`seed 7 after ${MAX_MAP_ATTEMPTS} attempts`);
});
