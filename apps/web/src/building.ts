import { type GameView, type Order, starById } from '@driftward/rules';

const SHIP_ITEMS = ['transport', 'freight', 'scout', 'frigate', 'cruiser', 'dreadnought'] as const;

export type ShipItem = (typeof SHIP_ITEMS)[number];

export interface Building {
  readonly colony: string;
  readonly star: string;
  readonly name: string;
  readonly items: readonly (readonly [ShipItem, number])[];
}

export const building = (view: GameView, orders: readonly Order[]): Building[] =>
  orders.flatMap((o) => {
    if (o.type !== 'build') return [];
    const colony = view.colonies.find((c) => c.id === o.colony);
    const items = SHIP_ITEMS.map((k) => [k, o.items[k] ?? 0] as const).filter(([, n]) => n > 0);
    if (!colony || items.length === 0) return [];
    return [
      { colony: colony.id, star: colony.star, name: starById(view.map, colony.star).name, items },
    ];
  });
