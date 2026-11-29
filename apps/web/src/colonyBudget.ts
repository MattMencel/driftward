import {
  type BuildItem,
  type ColonyView,
  type GameView,
  has,
  isBesieged,
  type Order,
  type Payments,
  PRICES,
  projectColony,
  researchAfter,
  TECHS,
  UNIT_TECH,
} from '@driftward/rules';
import { without } from './orderList';
import { applyPlan, type Plan, planCapacity, researchSpend } from './researchPlan';

export const SHIP_ITEMS: readonly BuildItem[] = [
  'transport',
  'freight',
  'scout',
  'frigate',
  'cruiser',
  'dreadnought',
];

export const DEFENCE_ITEMS: readonly BuildItem[] = ['defense', 'heavy', 'fortress', 'shield'];

export const BUILD_ITEMS: readonly BuildItem[] = [
  'transport',
  'scout',
  'freight',
  'frigate',
  'cruiser',
  'dreadnought',
  'industry',
  'defense',
  'heavy',
  'fortress',
  'shield',
];

export type Items = Partial<Record<BuildItem, number>>;

export interface ColonyBudget {
  readonly output: number;
  readonly building: number;
  readonly researching: number;
  readonly left: number;
  readonly items: Items;
  readonly research: Payments;
  readonly researchMax: number;
  readonly setBuild: (next: Items) => Order[];
  readonly setResearch: (amount: number) => Order[];
  readonly blocked: (item: BuildItem) => string | null;
  readonly offered: (item: BuildItem) => boolean;
}

export const colonyOutput = (view: GameView, c: ColonyView): number =>
  projectColony(
    { ...c, population: c.population ?? 0, industry: c.industry ?? 0 },
    view.systems[c.star]![c.planet]!,
  ).output;

export const colonyBudget = (
  view: GameView,
  orders: Order[],
  plan: Plan,
  c: ColonyView,
): ColonyBudget => {
  const mine = view.colonies.filter((k) => k.controller === view.player);
  const amounts = mine.map((k) => [k.id, researchSpend(orders, k.id)] as const);
  const output = colonyOutput(view, c);
  const build = orders.find((o) => o.type === 'build' && o.colony === c.id);
  const items: Items = build?.type === 'build' ? build.items : {};
  const research: Payments = build?.type === 'build' ? (build.research ?? {}) : {};
  const building = BUILD_ITEMS.reduce((sum, k) => sum + PRICES[k] * (items[k] ?? 0), 0);
  const researching = researchSpend(orders, c.id);
  const left = output - building - researching;
  const others = amounts.reduce((sum, [id, n]) => sum + (id === c.id ? 0 : n), 0);
  const capacity = planCapacity(view.research, plan);
  const researchMax = Math.max(researching, Math.min(output - building, capacity - others));
  const unlocked = researchAfter(view, orders);
  const besieged = isBesieged(c, view.fleets, view.map);

  const offered = (k: BuildItem) => {
    if (k === 'freight') return (c.industry ?? 0) > 0;
    return k !== 'shield' || !c.shield;
  };
  const blocked = (k: BuildItem): string | null => {
    const needs = UNIT_TECH[k];
    if (needs && !has(unlocked, needs)) return `needs ${TECHS[needs].name}`;
    if (besieged && SHIP_ITEMS.includes(k)) return 'besieged';
    if (PRICES[k] > left) return 'over budget';
    return null;
  };

  return {
    output,
    building,
    researching,
    left,
    items,
    research,
    researchMax,
    offered,
    blocked,
    setBuild: (next) => [
      ...without(orders, 'build', c.id),
      {
        type: 'build',
        colony: c.id,
        items: next,
        ...(Object.keys(research).length > 0 ? { research } : {}),
      },
    ],
    setResearch: (n) =>
      applyPlan(
        orders,
        view.research,
        plan,
        amounts.map(([id, v]) => [id, id === c.id ? n : v] as const),
      ),
  };
};
