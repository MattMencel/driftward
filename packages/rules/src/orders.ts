import { isBesieged } from './combat';
import { isConquered, projectColony } from './economy';
import { distance, type Hex } from './hex';
import {
  fleetSpeed,
  has,
  industryCap,
  type Payments,
  payResearch,
  remainingCost,
  researchBlocker,
  supplyRange,
  TECHS,
  type TechId,
  UNIT_TECH,
} from './research';
import { nebulaSet, planRoute, stepsThisTurn } from './routes';
import {
  type BuildItem,
  type Cargo,
  carrying,
  type Fleet,
  isProductionTurn,
  isWarship,
  type PlanetRef,
  PRICES,
  type ShipType,
  type Stance,
} from './state';
import { type GameView, ownFleets, starAt, starById } from './view';

export interface MoveOrder {
  readonly type: 'move';
  readonly fleet: string;
  readonly destination: string;
  readonly via?: readonly string[];
  readonly ships?: readonly string[];
}

export interface HoldOrder {
  readonly type: 'hold';
  readonly fleet: string;
}

export interface MergeOrder {
  readonly type: 'merge';
  readonly fleets: readonly string[];
}

export interface UnloadOrder {
  readonly type: 'unload';
  readonly fleet: string;
  readonly target: PlanetRef;
  readonly count: number;
  readonly cargo?: Cargo;
}

export interface AttackOrder {
  readonly type: 'attack';
  readonly fleet: string;
  readonly colony: string;
}

export interface StanceOrder {
  readonly type: 'stance';
  readonly fleet: string;
  readonly target?: Stance['target'];
  readonly retreat?: Stance['retreat'];
}

export interface SplitOrder {
  readonly type: 'split';
  readonly fleet: string;
  readonly ships: readonly string[];
  readonly as: string;
}

export interface BuildOrder {
  readonly type: 'build';
  readonly colony: string;
  readonly items: Partial<Record<BuildItem, number>>;
  readonly research?: Payments;
}

export type Order =
  | MoveOrder
  | HoldOrder
  | MergeOrder
  | UnloadOrder
  | AttackOrder
  | StanceOrder
  | SplitOrder
  | BuildOrder;

const sameHex = (a: Hex, b: Hex) => a.q === b.q && a.r === b.r;

export const supplySources = (view: GameView): Hex[] => {
  const colonies = view.colonies.filter(
    (c) => c.owner === view.player && c.controller === view.player,
  );
  if (colonies.length === 0) return [view.players[view.player]!.entry];
  return colonies.map((c) => starById(view.map, c.star).hex);
};

export const inSupply = (view: GameView, hex: Hex): boolean =>
  supplySources(view).some((s) => distance(s, hex) <= supplyRange(view.research));

export const speedOf = (
  view: Pick<GameView, 'research'>,
  ships: readonly { readonly type: ShipType }[],
): number => fleetSpeed(view.research, ships);

export const canTakeOrders = (view: GameView, fleet: Fleet): boolean =>
  has(view.research, 'subspaceComms') ||
  sameHex(fleet.hex, view.players[fleet.owner]!.entry) ||
  starAt(view.map, fleet.hex) !== undefined;

export const researchAfter = (view: Pick<GameView, 'research'>, orders: readonly Order[]) =>
  payResearch(
    view.research,
    orders.flatMap((o) => (o.type === 'build' && o.research ? [o.research] : [])),
  ).research;

export const splitFleets = (fleets: readonly Fleet[], orders: readonly Order[]): Fleet[] => {
  let out = [...fleets];
  for (const order of orders) {
    if (order.type !== 'split') continue;
    const parent = out.find((f) => f.id === order.fleet);
    if (!parent) continue;
    const taken = (s: { readonly id: string }) => order.ships.includes(s.id);
    out = out.map((f) => (f === parent ? { ...f, ships: f.ships.filter((s) => !taken(s)) } : f));
    out.push({
      ...parent,
      id: order.as,
      ships: parent.ships.filter(taken),
      destination: null,
      route: [],
    });
  }
  return out;
};

const validateSplits = (view: GameView, orders: readonly Order[]): string[] => {
  const errors: string[] = [];
  let fleets = ownFleets(view);
  for (const order of orders) {
    if (order.type !== 'split') continue;
    const parent = fleets.find((f) => f.id === order.fleet);
    if (!parent) {
      errors.push(`split: ${order.fleet} is not your fleet`);
      continue;
    }
    if (fleets.some((f) => f.id === order.as)) errors.push(`split: ${order.as} is already a fleet`);
    const taken = parent.ships.filter((s) => order.ships.includes(s.id));
    if (taken.length !== order.ships.length)
      errors.push(`split: some ships are not in ${parent.id}`);
    if (taken.length === 0 || taken.length === parent.ships.length)
      errors.push(`split: take some but not all of ${parent.id}`);
    fleets = splitFleets(fleets, [order]);
  }
  return errors;
};

export const movingShips = (fleet: Fleet, order: MoveOrder) =>
  order.ships ? fleet.ships.filter((s) => order.ships!.includes(s.id)) : fleet.ships;

export const routeFor = (view: GameView, fleet: Fleet, order: MoveOrder): Hex[] | null => {
  const stops = [...(order.via ?? []), order.destination].map(
    (id) => view.map.stars.find((s) => s.id === id)?.hex,
  );
  if (stops.some((h) => !h)) return null;
  const moving = movingShips(fleet, order);
  const supplied = moving.some((s) => s.type !== 'scout');
  return planRoute(view.map, fleet.hex, stops as Hex[], {
    speed: speedOf(view, moving),
    ...(supplied ? { allowed: (h: Hex) => inSupply(view, h) } : {}),
  });
};

const validateMove = (view: GameView, fleet: Fleet, order: MoveOrder): string[] => {
  const errors: string[] = [];
  const target = view.map.stars.find((s) => s.id === order.destination);
  if (!target) return [`${fleet.id}: unknown destination ${order.destination}`];
  if (sameHex(target.hex, fleet.hex))
    errors.push(`${fleet.id}: the destination is the star it is leaving`);
  for (const id of order.via ?? []) {
    if (!view.map.stars.some((s) => s.id === id))
      errors.push(`${fleet.id}: unknown waypoint ${id}`);
  }
  const moving = movingShips(fleet, order);
  if (order.ships) {
    if (moving.length !== order.ships.length)
      errors.push(`${fleet.id}: some ships are not in this fleet`);
    if (moving.length === 0 || moving.length === fleet.ships.length) {
      errors.push(`${fleet.id}: a split must move some but not all of the fleet`);
    }
  }
  if (errors.length === 0 && !routeFor(view, fleet, order)) {
    errors.push(`${fleet.id}: no route within supply range reaches the destination`);
  }
  return errors;
};

export const validateOrders = (view: GameView, orders: readonly Order[]): string[] => {
  const errors: string[] = validateSplits(view, orders);
  const own = new Map(splitFleets(ownFleets(view), orders).map((f) => [f.id, f]));
  const moves = new Map<string, MoveOrder>();
  const merged = new Set<string>();
  const built = new Set<string>();

  for (const order of orders) {
    const ids =
      order.type === 'merge'
        ? order.fleets
        : 'fleet' in order && order.type !== 'stance'
          ? [order.fleet]
          : [];
    for (const fid of ids) {
      const fleet = own.get(fid);
      if (fleet && !canTakeOrders(view, fleet))
        errors.push(`${fid}: a fleet in deep space can't take orders`);
    }
    if (order.type === 'hold') {
      const fleet = own.get(order.fleet);
      if (!fleet) errors.push(`hold: ${order.fleet} is not your fleet`);
      else if (fleet.route.length === 0) errors.push(`hold: ${fleet.id} is not travelling`);
    }
  }

  for (const order of orders) {
    if (order.type === 'merge') {
      const fleets = order.fleets.map((id) => own.get(id));
      if (fleets.length < 2 || fleets.some((f) => !f)) {
        errors.push(`merge: needs at least two of your fleets`);
        continue;
      }
      if (fleets.some((f) => !sameHex(f!.hex, fleets[0]!.hex)))
        errors.push(`merge: fleets are not in the same hex`);
      for (const id of order.fleets) {
        if (merged.has(id)) errors.push(`merge: ${id} is merged twice`);
        merged.add(id);
      }
    }
  }
  const absorbed = new Set(orders.flatMap((o) => (o.type === 'merge' ? o.fleets.slice(1) : [])));
  for (const order of orders) {
    if (order.type !== 'merge') continue;
    const [first, ...rest] = order.fleets.map((id) => own.get(id));
    if (!first || rest.some((f) => !f)) continue;
    own.set(first.id, { ...first, ships: [first, ...rest].flatMap((f) => f!.ships) });
  }

  for (const order of orders) {
    if (order.type === 'move') {
      const fleet = own.get(order.fleet);
      if (!fleet) {
        errors.push(`move: ${order.fleet} is not your fleet`);
        continue;
      }
      if (moves.has(fleet.id)) errors.push(`move: ${fleet.id} has more than one move order`);
      if (orders.some((o) => o.type === 'hold' && o.fleet === fleet.id))
        errors.push(`move: ${fleet.id} is also told to hold`);
      if (absorbed.has(fleet.id)) errors.push(`move: ${fleet.id} is merged into another fleet`);
      moves.set(fleet.id, order);
      errors.push(...validateMove(view, fleet, order));
    }
  }

  const unloading = new Map<string, number>();
  for (const order of orders) {
    if (order.type !== 'unload') continue;
    const fleet = own.get(order.fleet);
    if (!fleet) continue;
    const cargo = order.cargo ?? 'population';
    const key = `${fleet.id}/${cargo}`;
    const total = (unloading.get(key) ?? 0) + order.count;
    unloading.set(key, total);
    const loaded = carrying(fleet.ships, cargo).length;
    if (total > loaded && total - order.count <= loaded)
      errors.push(`unload: ${fleet.id} has only ${loaded} transports carrying ${cargo}`);
  }

  for (const order of orders) {
    if (order.type === 'unload') {
      const fleet = own.get(order.fleet);
      if (!fleet) {
        errors.push(`unload: ${order.fleet} is not your fleet`);
        continue;
      }
      const move = moves.get(fleet.id);
      if (move?.ships) errors.push(`unload: ${fleet.id} is splitting this turn`);
      if (absorbed.has(fleet.id)) errors.push(`unload: ${fleet.id} is merged into another fleet`);
      const cargo = order.cargo ?? 'population';
      const loaded = carrying(fleet.ships, cargo).length;
      if (!Number.isInteger(order.count) || order.count < 1 || order.count > loaded) {
        errors.push(`unload: ${fleet.id} has ${loaded} transports carrying ${cargo}`);
      }
      const planets = view.systems[order.target.star];
      const planet = planets?.[order.target.planet];
      if (!planet) {
        errors.push(`unload: that planet is not known to you`);
        continue;
      }
      if (
        cargo === 'population' &&
        planet.habitability === 'barren' &&
        !has(view.research, 'pressureDomes')
      )
        errors.push(`unload: barren worlds need Pressure Domes`);
      const holder = view.colonies.find(
        (c) => c.star === order.target.star && c.planet === order.target.planet,
      );
      if (holder && holder.controller !== view.player)
        errors.push(`unload: an enemy colony holds that planet`);
      if (holder && holder.owner !== view.player)
        errors.push(`unload: populations can't be mixed with a conquered colony`);
      if (cargo === 'industry') {
        if (!holder) errors.push(`unload: Industry can only go to one of your colonies`);
        else if (
          (holder.industry ?? 0) + order.count >
          industryCap(view.research, holder.population ?? 0)
        )
          errors.push(`unload: that colony can't take ${order.count} more Industry`);
      }
      const held = orders.some((o) => o.type === 'hold' && o.fleet === fleet.id);
      const route = move ? routeFor(view, fleet, move) : held ? [] : fleet.route;
      const speed = speedOf(view, move ? movingShips(fleet, move) : fleet.ships);
      const steps = route ? stepsThisTurn(route, speed, nebulaSet(view.map)) : 0;
      const end = route && steps > 0 ? route[steps - 1]! : fleet.hex;
      const target = starById(view.map, order.target.star).hex;
      if (!sameHex(end, target) && !sameHex(fleet.hex, target)) {
        errors.push(`unload: ${fleet.id} is not at that star and does not end this turn there`);
      }
    }
  }

  for (const order of orders) {
    if (order.type === 'stance') {
      if (!own.has(order.fleet)) errors.push(`stance: ${order.fleet} is not your fleet`);
    }
    if (order.type === 'attack') {
      const fleet = own.get(order.fleet);
      if (!fleet) {
        errors.push(`attack: ${order.fleet} is not your fleet`);
        continue;
      }
      if (!fleet.ships.some((s) => isWarship(s.type)))
        errors.push(`attack: ${fleet.id} has no warships`);
      const colony = view.colonies.find((c) => c.id === order.colony);
      if (!colony || colony.controller === view.player) {
        errors.push(`attack: ${order.colony} is not an enemy colony you can see`);
        continue;
      }
      const move = moves.get(fleet.id);
      const held = orders.some((o) => o.type === 'hold' && o.fleet === fleet.id);
      const route = move ? routeFor(view, fleet, move) : held ? [] : fleet.route;
      const speed = speedOf(view, move ? movingShips(fleet, move) : fleet.ships);
      const steps = route ? stepsThisTurn(route, speed, nebulaSet(view.map)) : 0;
      const end = route && steps > 0 ? route[steps - 1]! : fleet.hex;
      if (!sameHex(end, starById(view.map, colony.star).hex)) {
        errors.push(`attack: ${fleet.id} does not end this turn at that colony`);
      }
    }
  }

  const after = researchAfter(view, orders);
  const paying: Partial<Record<TechId, number>> = {};
  for (const order of orders) {
    if (order.type === 'build') {
      if (!isProductionTurn(view.turn, view.lastTurn)) {
        errors.push(`build: turn ${view.turn} has no Production phase`);
        continue;
      }
      const colony = view.colonies.find(
        (c) => c.id === order.colony && c.controller === view.player,
      );
      if (!colony) {
        errors.push(`build: ${order.colony} is not your colony`);
        continue;
      }
      if (built.has(colony.id)) errors.push(`build: ${colony.id} has more than one build order`);
      built.add(colony.id);
      const planet = view.systems[colony.star]![colony.planet]!;
      const core = {
        ...colony,
        population: colony.population ?? 0,
        industry: colony.industry ?? 0,
      };
      const { population, output } = projectColony(core, planet);
      const counts = order.items;
      const research = order.research ?? {};
      if (
        [...Object.values(counts), ...Object.values(research)].some(
          (n) => !Number.isInteger(n) || n! < 0,
        )
      ) {
        errors.push(`build: ${colony.id} has an invalid count`);
        continue;
      }
      const cost =
        (Object.keys(counts) as BuildItem[]).reduce((sum, k) => sum + PRICES[k] * counts[k]!, 0) +
        Object.values(research).reduce((sum, n) => sum + n!, 0);
      if (cost > output) errors.push(`build: ${colony.id} spends ${cost} of ${output} Output`);
      for (const id of Object.keys(research) as TechId[]) {
        if (!(id in TECHS)) errors.push(`research: unknown technology ${id}`);
        else paying[id] = (paying[id] ?? 0) + research[id]!;
      }
      for (const item of Object.keys(counts) as BuildItem[]) {
        const needs = UNIT_TECH[item];
        if (needs && (counts[item] ?? 0) > 0 && !has(after, needs))
          errors.push(`build: ${item} needs ${TECHS[needs].name}`);
      }
      if ((counts.shield ?? 0) > (colony.shield ? 0 : 1))
        errors.push(`build: ${colony.id} can have only one Planetary Shield`);
      const emigrants = counts.transport ?? 0;
      const freight = counts.freight ?? 0;
      const ships = (
        ['transport', 'freight', 'scout', 'frigate', 'cruiser', 'dreadnought'] as const
      ).some((k) => (counts[k] ?? 0) > 0);
      if (isBesieged(colony, view.fleets, view.map) && ships) {
        errors.push(`build: ${colony.id} is besieged and can't build ships`);
      }
      if (isConquered(colony) && emigrants + freight > 0)
        errors.push(`build: ${colony.id} is conquered; nothing can be shipped out`);
      if (freight > core.industry)
        errors.push(`build: ${colony.id} has only ${core.industry} Industry to ship`);
      if (emigrants > population)
        errors.push(`build: ${colony.id} has only ${population} population to load`);
      const industry = core.industry - freight + (counts.industry ?? 0);
      if (industry > industryCap(after, population - emigrants)) {
        errors.push(`build: ${colony.id} has more Industry than its population supports`);
      }
    }
  }
  for (const id of Object.keys(paying) as TechId[]) {
    if (!(id in TECHS)) continue;
    const blocker = researchBlocker(view.research, id);
    if (blocker) errors.push(`research: ${blocker}`);
    else if (paying[id]! > remainingCost(view.research, id))
      errors.push(
        `research: ${TECHS[id].name} needs only ${remainingCost(view.research, id)} more Output`,
      );
  }

  return errors;
};
