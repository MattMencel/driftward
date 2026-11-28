import {
  type BuildItem,
  type GameView,
  isProductionTurn,
  type Order,
  PRICES,
  projectColony,
  starById,
} from '@driftward/rules';

export interface Budget {
  readonly colony: string;
  readonly name: string;
  readonly output: number;
  readonly spent: number;
}

export const nextProductionTurn = (turn: number, lastTurn: number): number | null => {
  for (let t = turn + 1; t < lastTurn; t++) if (isProductionTurn(t, lastTurn)) return t;
  return null;
};

export const budgets = (view: GameView, orders: readonly Order[]): Budget[] =>
  view.colonies
    .filter((c) => c.controller === view.player)
    .map((c) => {
      const planet = view.systems[c.star]![c.planet]!;
      const { output } = projectColony(
        { ...c, population: c.population ?? 0, industry: c.industry ?? 0 },
        planet,
      );
      const build = orders.find((o) => o.type === 'build' && o.colony === c.id);
      const spent =
        build?.type === 'build'
          ? (Object.entries(build.items) as [BuildItem, number][]).reduce(
              (sum, [k, n]) => sum + PRICES[k] * n,
              0,
            ) + Object.values(build.research ?? {}).reduce((sum, n) => sum + (n ?? 0), 0)
          : 0;
      return { colony: c.id, name: starById(view.map, c.star).name, output, spent };
    });

export const unspent = (all: readonly Budget[]): number =>
  all.reduce((sum, b) => sum + Math.max(0, b.output - b.spent), 0);
