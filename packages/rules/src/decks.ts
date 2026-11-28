import { type Planet, SYSTEM_CARDS, type SystemCard } from './cards';
import type { Spectral, Star } from './map';
import { createRng } from './rng';

export interface DeckState {
  readonly piles: Readonly<Record<Spectral, readonly string[]>>;
  readonly revealed: Readonly<Record<string, string | null>>;
}

const DECK_SEED_SALT = 0x5eed_dec5;

const CARDS_BY_ID = new Map<string, SystemCard>(
  Object.values(SYSTEM_CARDS).flatMap((cards) => cards.map((c) => [c.id, c] as const)),
);

export const cardById = (id: string): SystemCard => {
  const card = CARDS_BY_ID.get(id);
  if (!card) throw new Error(`Unknown system card: ${id}`);
  return card;
};

export const createDeckState = (seed: number): DeckState => {
  const rng = createRng(seed ^ DECK_SEED_SALT);
  const piles = Object.fromEntries(
    (Object.keys(SYSTEM_CARDS) as Spectral[]).map((s) => [
      s,
      rng.shuffle(SYSTEM_CARDS[s].map((c) => c.id)),
    ]),
  ) as Record<Spectral, string[]>;
  return { piles, revealed: {} };
};

export const isRevealed = (state: DeckState, starId: string): boolean => starId in state.revealed;

export const revealSystem = (state: DeckState, star: Star): DeckState => {
  if (isRevealed(state, star.id)) return state;
  const [top, ...rest] = state.piles[star.spectral];
  return {
    piles: { ...state.piles, [star.spectral]: rest },
    revealed: { ...state.revealed, [star.id]: top ?? null },
  };
};

export const systemPlanets = (state: DeckState, starId: string): readonly Planet[] | undefined => {
  if (!isRevealed(state, starId)) return undefined;
  const id = state.revealed[starId];
  return id ? cardById(id).planets : [];
};
