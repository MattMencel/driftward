import {
  type BuildOrder,
  type Order,
  type Payments,
  type Research,
  remainingCost,
  researchBlocker,
  type TechId,
} from '@driftward/rules';

export type Plan = readonly TechId[];

export const livePlan = (research: Research, plan: Plan): TechId[] =>
  plan.filter((id) => researchBlocker(research, id) === null);

export const planCapacity = (research: Research, plan: Plan): number =>
  plan.reduce((sum, id) => sum + remainingCost(research, id), 0);

export const allocate = (
  research: Research,
  plan: Plan,
  amounts: readonly (readonly [string, number])[],
): Record<string, Payments> => {
  const owed = new Map(plan.map((id) => [id, remainingCost(research, id)]));
  return Object.fromEntries(
    amounts.map(([colony, amount]) => {
      const paying: Partial<Record<TechId, number>> = {};
      let left = amount;
      for (const id of plan) {
        const take = Math.min(left, owed.get(id) ?? 0);
        if (take <= 0) continue;
        paying[id] = take;
        owed.set(id, owed.get(id)! - take);
        left -= take;
      }
      return [colony, paying];
    }),
  );
};

export const researchSpend = (orders: readonly Order[], colony: string): number => {
  const build = orders.find((o) => o.type === 'build' && o.colony === colony);
  return build?.type === 'build'
    ? Object.values(build.research ?? {}).reduce((sum, n) => sum + (n ?? 0), 0)
    : 0;
};

export const applyPlan = (
  orders: readonly Order[],
  research: Research,
  plan: Plan,
  amounts: readonly (readonly [string, number])[],
): Order[] => {
  const paying = allocate(research, plan, amounts);
  const builds = new Map(
    orders.flatMap((o) => (o.type === 'build' ? [[o.colony, o] as const] : [])),
  );
  const rest = orders.filter((o) => o.type !== 'build' || !(o.colony in paying));
  const rebuilt = amounts.flatMap(([colony]): BuildOrder[] => {
    const items = builds.get(colony)?.items ?? {};
    const pay = paying[colony] ?? {};
    const hasItems = Object.values(items).some((n) => (n ?? 0) > 0);
    const hasPay = Object.keys(pay).length > 0;
    if (!hasItems && !hasPay) return [];
    return [{ type: 'build', colony, items, ...(hasPay ? { research: pay } : {}) }];
  });
  return [...rest, ...rebuilt];
};
