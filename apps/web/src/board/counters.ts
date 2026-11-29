import type { Ship, ShipType, SizeBand } from '@driftward/rules';

export type View = 'system' | 'counters';

export type Face =
  | { readonly kind: 'up'; readonly icon: ShipType; readonly count: number }
  | { readonly kind: 'down'; readonly band: 'S' | 'M' | 'L' };

const RANK: readonly ShipType[] = ['dreadnought', 'cruiser', 'frigate', 'scout', 'transport'];

const BAND = { small: 'S', medium: 'M', large: 'L' } as const;

export const DETAIL_SCALE = 2;

export const showChits = (view: View, scale: number) =>
  view === 'counters' && scale >= DETAIL_SCALE;

export const face = (fleet: {
  readonly ships: readonly Ship[] | null;
  readonly size: SizeBand;
}): Face => {
  const { ships } = fleet;
  if (!ships || ships.length === 0) return { kind: 'down', band: BAND[fleet.size] };
  const icon = RANK.find((t) => ships.some((s) => s.type === t)) ?? 'transport';
  return { kind: 'up', icon, count: ships.length };
};

export const openingView = (production: boolean): View => (production ? 'system' : 'counters');
