import { distance, type Hex, hexKey, neighbors } from './hex';
import { type GalaxyMap, inBounds } from './map';
import { BASE_SPEED, has } from './research';
import type { Rng } from './rng';
import { nebulaSet, planLeg } from './routes';
import {
  BATTERY_CLASS,
  type BatteryType,
  type Colony,
  type CombatClass,
  type Fleet,
  isWarship,
  KILL_ON,
  MAX_BATTLE_ROUNDS,
  type PlayerState,
  SHIP_CLASS,
  type ShipType,
} from './state';
import { starAt, starById } from './view';

export type CombatEvent =
  | {
      readonly type: 'battle';
      readonly star: string;
      readonly players: readonly number[];
      readonly rounds: number;
      readonly forces: readonly {
        readonly owner: number;
        readonly ships: Partial<Record<ShipType, number>>;
      }[];
      readonly witnesses: readonly number[];
    }
  | {
      readonly type: 'destroyed';
      readonly owner: number;
      readonly star: string;
      readonly unit: ShipType | BatteryType;
      readonly players: readonly number[];
    }
  | {
      readonly type: 'retreated';
      readonly owner: number;
      readonly fleet: string;
      readonly star: string;
      readonly to: Hex;
    }
  | {
      readonly type: 'colonyAttacked';
      readonly owner: number;
      readonly attacker: number;
      readonly colony: string;
      readonly rounds: number;
      readonly conquered: boolean;
    }
  | {
      readonly type: 'attackFailed';
      readonly owner: number;
      readonly fleet: string;
      readonly reason: string;
    }
  | { readonly type: 'reverted'; readonly owner: number; readonly colony: string };

export interface CombatWorld {
  fleets: Fleet[];
  colonies: Colony[];
  players: PlayerState[];
  events: { push(e: CombatEvent): void };
  rng: Rng;
}

type ArmedClass = Exclude<CombatClass, 'unarmed'>;
const ARMED: readonly ArmedClass[] = ['light', 'medium', 'heavy'];
const SIZE_ORDER: readonly CombatClass[] = ['heavy', 'medium', 'light', 'unarmed'];

export const rollKill = (
  rng: Rng,
  attacker: ArmedClass,
  target: CombatClass,
  weaker = 0,
): boolean => {
  const index = ARMED.indexOf(attacker) - weaker;
  if (index < 0) return false;
  const need = KILL_ON[ARMED[index]!][target];
  if (need <= 0) return false;
  if (need >= 6) return true;
  return rng.int(6) + 1 <= need;
};

const shoot = (
  w: CombatWorld,
  shooter: number,
  attacker: ArmedClass,
  target: { readonly cls: CombatClass; readonly ship: number | null },
  { weaker = 0, warship = true } = {},
): boolean => {
  const tech = (player: number) => w.players[player]!.research;
  const fireControl = has(tech(shooter), 'fireControl');
  for (let shot = 0; shot < (warship && fireControl ? 2 : 1); shot++) {
    if (!rollKill(w.rng, attacker, target.cls, weaker)) continue;
    const hardened = target.ship !== null && has(tech(target.ship), 'hardenedHulls');
    return !(hardened && !fireControl && w.rng.int(2) === 0);
  }
  return false;
};

interface Target {
  readonly key: string;
  readonly cls: CombatClass;
}

const pickTarget = (
  candidates: readonly Target[],
  shots: Map<string, number>,
): Target | undefined => {
  for (const cls of SIZE_ORDER) {
    const group = candidates.filter((c) => c.cls === cls);
    if (group.length === 0) continue;
    return group.reduce((best, c) =>
      (shots.get(c.key) ?? 0) < (shots.get(best.key) ?? 0) ? c : best,
    );
  }
  return undefined;
};

const supplyHexes = (w: CombatWorld, map: GalaxyMap, player: number): Hex[] => {
  const homes = w.colonies.filter((c) => c.owner === player && c.controller === player);
  if (homes.length > 0) return homes.map((c) => starById(map, c.star).hex);
  return [w.players[player]!.entry];
};

const retreat = (w: CombatWorld, map: GalaxyMap, fleet: Fleet, star: string): boolean => {
  const nebula = nebulaSet(map);
  const homes = supplyHexes(w, map, fleet.owner);
  const nearHome = (h: Hex) => Math.min(...homes.map((s) => distance(s, h)));
  const options = neighbors(fleet.hex).filter(
    (h) => inBounds(h, map.cols, map.rows) && !nebula.has(hexKey(h)) && !starAt(map, h),
  );
  if (options.length === 0) return false;
  const to = options.reduce((worst, h) => (nearHome(h) > nearHome(worst) ? h : worst));
  const home = homes.reduce((best, h) => (distance(h, to) < distance(best, to) ? h : best));
  const route = planLeg(map, to, home, { speed: BASE_SPEED }) ?? [];
  const destination = starAt(map, home)?.id ?? null;
  w.fleets = w.fleets.map((f) => (f.id === fleet.id ? { ...f, hex: to, route, destination } : f));
  w.events.push({ type: 'retreated', owner: fleet.owner, fleet: fleet.id, star, to });
  return true;
};

const battleAt = (w: CombatWorld, map: GalaxyMap, starId: string, hex: Hex) => {
  const here = () => w.fleets.filter((f) => hexKey(f.hex) === hexKey(hex));
  const owners = () => [...new Set(here().map((f) => f.owner))];
  const armed = (owner: number) =>
    here().some((f) => f.owner === owner && f.ships.some((s) => isWarship(s.type)));
  const participants = owners();
  const forces = participants.map((owner) => {
    const ships: Partial<Record<ShipType, number>> = {};
    for (const s of here()
      .filter((f) => f.owner === owner)
      .flatMap((f) => f.ships))
      ships[s.type] = (ships[s.type] ?? 0) + 1;
    return { owner, ships };
  });
  const retreated = new Set<string>();
  const leave = (fleet: Fleet) => {
    if (retreat(w, map, fleet, starId)) retreated.add(fleet.id);
  };

  for (const fleet of here()) {
    if (
      fleet.stance.retreat === 'immediately' &&
      owners().some((o) => o !== fleet.owner && armed(o))
    )
      leave(fleet);
  }

  let rounds = 0;
  while (rounds < MAX_BATTLE_ROUNDS) {
    const sides = owners();
    if (sides.length < 2 || !sides.some(armed)) break;
    rounds++;
    const fleets = here();
    const killed = new Set<string>();
    const shots = new Map<string, number>();
    const ownerOf = new Map(fleets.flatMap((f) => f.ships.map((s) => [s.id, f.owner] as const)));
    for (const fleet of fleets) {
      const enemies = fleets.filter((f) => f.owner !== fleet.owner).flatMap((f) => f.ships);
      for (const ship of fleet.ships) {
        if (!isWarship(ship.type)) continue;
        const preferred = enemies.filter(
          (e) => isWarship(e.type) === (fleet.stance.target === 'warships'),
        );
        const pool = (preferred.length > 0 ? preferred : enemies).map((e) => ({
          key: e.id,
          cls: SHIP_CLASS[e.type],
        }));
        const target = pickTarget(pool, shots);
        if (!target) continue;
        shots.set(target.key, (shots.get(target.key) ?? 0) + 1);
        const hit = shoot(w, fleet.owner, SHIP_CLASS[ship.type] as ArmedClass, {
          cls: target.cls,
          ship: ownerOf.get(target.key)!,
        });
        if (hit) killed.add(target.key);
      }
    }
    const lost = new Map<number, number>();
    w.fleets = w.fleets.map((f) => {
      if (hexKey(f.hex) !== hexKey(hex)) return f;
      const dead = f.ships.filter((s) => killed.has(s.id));
      for (const s of dead) {
        w.events.push({
          type: 'destroyed',
          owner: f.owner,
          star: starId,
          unit: s.type,
          players: participants,
        });
        if (isWarship(s.type)) lost.set(f.owner, (lost.get(f.owner) ?? 0) + 1);
      }
      return dead.length > 0 ? { ...f, ships: f.ships.filter((s) => !killed.has(s.id)) } : f;
    });
    w.fleets = w.fleets.filter((f) => f.ships.length > 0);

    for (const owner of owners()) {
      if (armed(owner) || !owners().some((o) => o !== owner && armed(o))) continue;
      for (const fleet of here().filter((f) => f.owner === owner)) {
        if (fleet.stance.retreat !== 'never') {
          leave(fleet);
          if (retreated.has(fleet.id)) continue;
        }
        for (const s of fleet.ships) {
          w.events.push({
            type: 'destroyed',
            owner,
            star: starId,
            unit: s.type,
            players: participants,
          });
        }
        w.fleets = w.fleets.filter((f) => f.id !== fleet.id);
      }
    }
    for (const owner of owners()) {
      const mine = lost.get(owner) ?? 0;
      const theirs = Math.max(
        0,
        ...[...lost.entries()].filter(([o]) => o !== owner).map(([, n]) => n),
      );
      if (mine <= theirs) continue;
      for (const fleet of here().filter((f) => f.owner === owner && f.stance.retreat === 'losing'))
        leave(fleet);
    }
  }
  w.events.push({
    type: 'battle',
    star: starId,
    players: participants,
    rounds,
    forces,
    witnesses: [],
  });
};

export const fightBattles = (w: CombatWorld, map: GalaxyMap) => {
  for (const star of map.stars) {
    const fleets = w.fleets.filter((f) => hexKey(f.hex) === hexKey(star.hex));
    const owners = new Set(fleets.map((f) => f.owner));
    const anyArmed = fleets.some((f) => f.ships.some((s) => isWarship(s.type)));
    if (owners.size >= 2 && anyArmed) battleAt(w, map, star.id, star.hex);
  }
};

export interface AttackOrderLike {
  readonly fleet: string;
  readonly colony: string;
}

export const attackColonies = (
  w: CombatWorld,
  map: GalaxyMap,
  attacks: readonly { player: number; order: AttackOrderLike }[],
) => {
  for (const { player, order } of attacks) {
    const fail = (reason: string) =>
      w.events.push({ type: 'attackFailed', owner: player, fleet: order.fleet, reason });
    const fleet = w.fleets.find((f) => f.id === order.fleet && f.owner === player);
    const colony = w.colonies.find((c) => c.id === order.colony);
    if (!fleet || !colony) {
      fail('the fleet or the colony is gone');
      continue;
    }
    const hex = starById(map, colony.star).hex;
    if (hexKey(fleet.hex) !== hexKey(hex)) {
      fail('the fleet did not reach the colony');
      continue;
    }
    if (colony.controller === player) continue;
    const atStar = w.fleets.filter((f) => hexKey(f.hex) === hexKey(hex));
    if (atStar.some((f) => f.owner !== player && f.ships.some((s) => isWarship(s.type)))) {
      fail('enemy warships still hold the system');
      continue;
    }
    const attackers = () =>
      w.fleets
        .filter((f) => f.owner === player && hexKey(f.hex) === hexKey(hex))
        .flatMap((f) => f.ships.filter((s) => isWarship(s.type)));
    if (attackers().length === 0) {
      fail('no warships to attack with');
      continue;
    }
    let batteries = (Object.keys(colony.batteries) as BatteryType[]).flatMap((type) =>
      Array.from({ length: colony.batteries[type] }, (_, i) => ({ key: `${type}${i}`, type })),
    );
    const weaker = colony.shield ? 1 : 0;
    const defender = colony.controller;
    let rounds = 0;
    while (batteries.length > 0 && attackers().length > 0 && rounds < MAX_BATTLE_ROUNDS) {
      rounds++;
      const ships = attackers();
      const deadBatteries = new Set<string>();
      const deadShips = new Set<string>();
      const batteryShots = new Map<string, number>();
      for (const ship of ships) {
        const target = pickTarget(
          batteries.map((b) => ({ key: b.key, cls: BATTERY_CLASS[b.type] })),
          batteryShots,
        );
        if (!target) break;
        batteryShots.set(target.key, (batteryShots.get(target.key) ?? 0) + 1);
        const hit = shoot(
          w,
          player,
          SHIP_CLASS[ship.type] as ArmedClass,
          { cls: target.cls, ship: null },
          { weaker },
        );
        if (hit) deadBatteries.add(target.key);
      }
      const shipShots = new Map<string, number>();
      for (const battery of batteries) {
        const target = pickTarget(
          ships.map((s) => ({ key: s.id, cls: SHIP_CLASS[s.type] })),
          shipShots,
        );
        if (!target) break;
        shipShots.set(target.key, (shipShots.get(target.key) ?? 0) + 1);
        const hit = shoot(
          w,
          defender,
          BATTERY_CLASS[battery.type] as ArmedClass,
          { cls: target.cls, ship: player },
          { warship: false },
        );
        if (hit) deadShips.add(target.key);
      }
      for (const b of batteries.filter((b) => deadBatteries.has(b.key))) {
        w.events.push({
          type: 'destroyed',
          owner: defender,
          star: colony.star,
          unit: b.type,
          players: [player, defender],
        });
      }
      batteries = batteries.filter((b) => !deadBatteries.has(b.key));
      w.fleets = w.fleets
        .map((f) => {
          const dead = f.ships.filter((s) => deadShips.has(s.id));
          for (const s of dead) {
            w.events.push({
              type: 'destroyed',
              owner: f.owner,
              star: colony.star,
              unit: s.type,
              players: [player, defender],
            });
          }
          return dead.length > 0 ? { ...f, ships: f.ships.filter((s) => !deadShips.has(s.id)) } : f;
        })
        .filter((f) => f.ships.length > 0);
    }
    const remaining = { defense: 0, heavy: 0, fortress: 0 };
    for (const b of batteries) remaining[b.type]++;
    const conquered =
      batteries.length === 0 &&
      attackers().some((ship) => ARMED.indexOf(SHIP_CLASS[ship.type] as ArmedClass) >= weaker);
    w.colonies = w.colonies.map((c) =>
      c.id === colony.id
        ? { ...c, batteries: remaining, controller: conquered ? player : c.controller }
        : c,
    );
    w.events.push({
      type: 'colonyAttacked',
      owner: defender,
      attacker: player,
      colony: colony.id,
      rounds,
      conquered,
    });
  }
};

export const revertColonies = (w: CombatWorld, map: GalaxyMap) => {
  w.colonies = w.colonies.map((c) => {
    if (c.controller === c.owner) return c;
    const hex = starById(map, c.star).hex;
    const garrisoned = w.fleets.some(
      (f) =>
        f.owner === c.controller &&
        hexKey(f.hex) === hexKey(hex) &&
        f.ships.some((s) => isWarship(s.type)),
    );
    if (garrisoned) return c;
    w.events.push({ type: 'reverted', owner: c.owner, colony: c.id });
    return { ...c, controller: c.owner };
  });
};

export const isBesieged = (
  colony: Pick<Colony, 'star' | 'controller'>,
  fleets: readonly { owner: number; hex: Hex; ships: readonly { type: ShipType }[] | null }[],
  map: GalaxyMap,
): boolean => {
  const hex = starById(map, colony.star).hex;
  return fleets.some(
    (f) =>
      f.owner !== colony.controller &&
      hexKey(f.hex) === hexKey(hex) &&
      (f.ships ?? []).some((s) => isWarship(s.type)),
  );
};
