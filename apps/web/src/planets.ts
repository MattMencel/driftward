import { distance, type GameView, type Hex, type Planet } from '@driftward/rules';

export type PlanetFilter = 'all' | 'open' | 'prime';

export type KnownRow =
  | {
      readonly kind: 'planet';
      readonly star: string;
      readonly name: string;
      readonly planet: Planet;
      readonly controller: number | null;
      readonly lastSeen: number;
      readonly hexes: number;
    }
  | {
      readonly kind: 'unexplored';
      readonly star: string;
      readonly name: string;
      readonly count: number;
      readonly hexes: number;
    };

const ROMAN = ['I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII'];

const RANK = { prime: 0, marginal: 1, hostile: 2, barren: 3 } as const;

const homes = (view: GameView): Hex[] => {
  const own = view.colonies
    .filter((c) => c.controller === view.player)
    .map((c) => view.map.stars.find((s) => s.id === c.star)!.hex);
  return own.length > 0 ? own : [view.players[view.player]!.entry];
};

const order = (view: GameView, row: KnownRow): number[] => {
  if (row.kind === 'unexplored') return [4, row.hexes];
  const group = row.controller === view.player ? 0 : row.controller === null ? 1 : 2;
  return [group, RANK[row.planet.habitability], -row.planet.cap, row.hexes];
};

const compare = (a: number[], b: number[]): number => {
  for (let i = 0; i < a.length; i++) if (a[i] !== b[i]) return a[i]! - b[i]!;
  return 0;
};

export const knownPlanets = (view: GameView): KnownRow[] => {
  const from = homes(view);
  const rows: KnownRow[] = view.map.stars.flatMap((star): KnownRow[] => {
    const hexes = Math.min(...from.map((h) => distance(h, star.hex)));
    const planets = view.systems[star.id];
    if (!planets) {
      const count = view.sensed[star.id] ?? 0;
      return count > 0
        ? [{ kind: 'unexplored', star: star.id, name: star.name, count, hexes }]
        : [];
    }
    return planets.map((planet, i) => {
      const colony = view.colonies.find((c) => c.star === star.id && c.planet === i);
      return {
        kind: 'planet',
        star: star.id,
        name: `${star.name} ${ROMAN[i] ?? i + 1}`,
        planet,
        controller: colony?.controller ?? null,
        lastSeen: colony?.lastSeen ?? view.turn,
        hexes,
      };
    });
  });
  return rows.sort((a, b) => compare(order(view, a), order(view, b)));
};

export const filterPlanets = (rows: readonly KnownRow[], filter: PlanetFilter): KnownRow[] =>
  rows.filter((r) =>
    filter === 'all'
      ? true
      : r.kind === 'planet' &&
        r.controller === null &&
        (filter === 'open'
          ? r.planet.habitability !== 'barren'
          : r.planet.habitability === 'prime'),
  );
