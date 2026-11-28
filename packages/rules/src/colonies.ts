import { systemPlanets } from './decks';
import { growth, isConquered, projectColony } from './economy';
import { hexKey } from './hex';
import type { BuildOrder, UnloadOrder } from './orders';
import { industryCap, payResearch, populationCap } from './research';
import {
  type Colony,
  carrying,
  DEFAULT_STANCE,
  type GameState,
  NO_BATTERIES,
  type Ship,
} from './state';
import { starById } from './view';
import { id, type Working } from './working';

export const unload = (
  w: Working,
  state: GameState,
  orders: { player: number; order: UnloadOrder }[],
) => {
  const targetKey = (o: UnloadOrder) => `${o.target.star}/${o.target.planet}`;
  const claimants = new Map<string, Set<number>>();
  for (const { player, order } of orders) {
    const taken = w.colonies.some((c) => `${c.star}/${c.planet}` === targetKey(order));
    if (!taken)
      claimants.set(targetKey(order), (claimants.get(targetKey(order)) ?? new Set()).add(player));
  }
  for (const { player, order } of orders) {
    const fail = (reason: string) =>
      w.events.push({ type: 'unloadFailed', owner: player, fleet: order.fleet, reason });
    const fleet = w.fleets.find((f) => f.id === order.fleet);
    const star = starById(state.map, order.target.star);
    if (!fleet || hexKey(fleet.hex) !== hexKey(star.hex)) {
      fail('the fleet did not reach the star');
      continue;
    }
    if ((claimants.get(targetKey(order))?.size ?? 0) > 1) {
      fail('another player unloaded onto the same planet this turn');
      continue;
    }
    const holder = w.colonies.find(
      (c) => c.star === order.target.star && c.planet === order.target.planet,
    );
    if (holder && (holder.owner !== player || holder.controller !== player)) {
      fail('an enemy colony holds the planet');
      continue;
    }
    const cargo = order.cargo ?? 'population';
    if (cargo === 'industry' && !holder) {
      fail("Industry can't found a colony");
      continue;
    }
    const loaded = carrying(fleet.ships, cargo);
    const count = Math.min(order.count, loaded.length);
    if (count === 0) {
      fail('no loaded transports remain');
      continue;
    }
    const used = new Set(loaded.slice(0, count));
    w.fleets = w.fleets
      .map((f) => (f.id === fleet.id ? { ...f, ships: f.ships.filter((s) => !used.has(s)) } : f))
      .filter((f) => f.ships.length > 0);
    if (holder) {
      const research = w.players[player]!.research;
      w.colonies = w.colonies.map((c) => {
        if (c.id !== holder.id) return c;
        if (cargo === 'population') return { ...c, population: c.population + count };
        return {
          ...c,
          industry: Math.min(c.industry + count, industryCap(research, c.population)),
        };
      });
      w.events.push({
        type: 'unloaded',
        owner: player,
        colony: holder.id,
        count,
        founded: false,
        cargo,
      });
    } else {
      const colony: Colony = {
        id: id(w, 'c'),
        owner: player,
        controller: player,
        ...order.target,
        population: count,
        industry: 0,
        batteries: NO_BATTERIES,
        shield: false,
      };
      w.colonies.push(colony);
      w.events.push({
        type: 'unloaded',
        owner: player,
        colony: colony.id,
        count,
        founded: true,
        cargo,
      });
    }
  }
};

const research = (w: Working, builds: { player: number; order: BuildOrder }[]) => {
  w.players = w.players.map((p) => {
    const paid = builds.flatMap(({ player, order }) =>
      player === p.id && order.research ? [order.research] : [],
    );
    if (paid.length === 0) return p;
    const { research, completed } = payResearch(p.research, paid);
    for (const tech of completed) w.events.push({ type: 'researched', owner: p.id, tech });
    return { ...p, research };
  });
};

export const produce = (
  w: Working,
  state: GameState,
  builds: { player: number; order: BuildOrder }[],
) => {
  research(w, builds);
  const byColony = new Map(builds.map(({ order }) => [order.colony, order.items]));
  w.colonies = w.colonies.map((colony) => {
    const planet = systemPlanets(w.decks, colony.star)![colony.planet]!;
    const { population: grown, output } = projectColony(colony, planet);
    const items = byColony.get(colony.id) ?? {};
    const ships: Ship[] = [];
    for (const type of ['scout', 'frigate', 'cruiser', 'dreadnought', 'transport'] as const) {
      for (let i = 0; i < (items[type] ?? 0); i++)
        ships.push({ id: id(w, 's'), type, loaded: type === 'transport' });
    }
    for (let i = 0; i < (items.freight ?? 0); i++)
      ships.push({ id: id(w, 's'), type: 'transport', loaded: true, cargo: 'industry' });
    if (ships.length > 0) {
      w.fleets.push({
        id: id(w, 'f'),
        owner: colony.controller,
        hex: starById(state.map, colony.star).hex,
        ships,
        destination: null,
        route: [],
        stance: DEFAULT_STANCE,
      });
    }
    const cap = populationCap(w.players[colony.controller]!.research, planet);
    const population = Math.min(grown - (items.transport ?? 0), cap);
    const grew = isConquered(colony) ? 0 : growth(colony.population, planet);
    w.events.push({
      type: 'produced',
      owner: colony.controller,
      colony: colony.id,
      growth: grew,
      output,
      built: items,
    });
    return {
      ...colony,
      population,
      industry: colony.industry + (items.industry ?? 0) - (items.freight ?? 0),
      batteries: {
        defense: colony.batteries.defense + (items.defense ?? 0),
        heavy: colony.batteries.heavy + (items.heavy ?? 0),
        fortress: colony.batteries.fortress + (items.fortress ?? 0),
      },
      shield: colony.shield || (items.shield ?? 0) > 0,
    };
  });
};
