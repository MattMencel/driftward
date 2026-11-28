import { describe, expect, it } from 'vitest';
import {
  type Colony,
  createRng,
  type Fleet,
  type GameState,
  NO_BATTERIES,
  type Order,
  resolveTurn,
  rollKill,
  type Ship,
  type ShipType,
  validateOrders,
  viewFor,
} from '../src';
import { explored, fleetOf, game, settleableStar, withFleet } from './helpers';

let serial = 0;
const ships = (type: ShipType, n: number): Ship[] =>
  Array.from({ length: n }, () => ({ id: `t${serial++}`, type, loaded: type === 'transport' }));

const meet = (
  state: GameState,
  a: Ship[],
  b: Ship[],
  stances: Partial<Record<0 | 1, Partial<Fleet['stance']>>> = {},
) => {
  const { star } = settleableStar(state);
  let s = explored(explored(state, 0, star), 1, star);
  s = withFleet(s, fleetOf(s, 0).id, {
    hex: star.hex,
    ships: a,
    stance: { ...fleetOf(s, 0).stance, ...stances[0] },
  });
  s = withFleet(s, fleetOf(s, 1).id, {
    hex: star.hex,
    ships: b,
    stance: { ...fleetOf(s, 1).stance, ...stances[1] },
  });
  return { state: s, star };
};

const colonyAt = (state: GameState, owner: number, changes: Partial<Colony> = {}): GameState => {
  const { star, planet } = settleableStar(state);
  const colony: Colony = {
    id: 'cx',
    owner,
    controller: owner,
    star: star.id,
    planet,
    population: 20,
    industry: 0,
    batteries: NO_BATTERIES,
    shield: false,
    ...changes,
  };
  return { ...explored(explored(state, 0, star), 1, star), colonies: [colony] };
};

const sum = (state: GameState, owner: number) =>
  state.fleets.filter((f) => f.owner === owner).flatMap((f) => f.ships).length;

describe('combat matrix', () => {
  it('lets light ships do nothing to heavy ones, and heavy ships always kill unarmed ones', () => {
    const rng = createRng(1);
    for (let i = 0; i < 50; i++) {
      expect(rollKill(rng, 'light', 'heavy')).toBe(false);
      expect(rollKill(rng, 'heavy', 'unarmed')).toBe(true);
      expect(rollKill(rng, 'light', 'light', 1)).toBe(false);
    }
  });
});

describe('battles', () => {
  it('fights until one side is gone and logs the battle', () => {
    const { state } = meet(game(3), ships('cruiser', 3), ships('frigate', 2));
    const { state: next, events } = resolveTurn(state, {});
    expect(events).toContainEqual(expect.objectContaining({ type: 'battle', players: [0, 1] }));
    expect(sum(next, 1)).toBe(0);
    expect(sum(next, 0)).toBeGreaterThan(0);
  });

  it('destroys the unarmed ships of a side with no warships', () => {
    const { state } = meet(game(4), ships('frigate', 1), ships('transport', 5));
    const { state: next } = resolveTurn(state, {});
    expect(sum(next, 1)).toBe(0);
  });

  it('pulls a fleet out before the fight when it is set to retreat immediately', () => {
    const { state, star } = meet(game(5), ships('dreadnought', 2), ships('frigate', 3), {
      1: { retreat: 'immediately' },
    });
    const { state: next, events } = resolveTurn(state, {});
    const fled = fleetOf(next, 1);
    expect(sum(next, 1)).toBe(3);
    expect(fled.hex).not.toEqual(star.hex);
    expect(fled.route.length).toBeGreaterThan(0);
    expect(events).toContainEqual(expect.objectContaining({ type: 'retreated', owner: 1 }));
  });

  it('hunts unarmed ships first when told to', () => {
    const { state } = meet(
      game(6),
      ships('dreadnought', 1),
      [...ships('frigate', 3), ...ships('transport', 3)],
      {
        0: { target: 'unarmed' },
      },
    );
    const { events } = resolveTurn(state, {});
    const first = events.find((e) => e.type === 'destroyed' && e.owner === 1);
    expect(first).toEqual(expect.objectContaining({ unit: 'transport' }));
  });

  it('is deterministic', () => {
    const { state } = meet(game(7), ships('frigate', 4), ships('frigate', 4));
    expect(resolveTurn(state, {})).toEqual(resolveTurn(state, {}));
  });

  it('lets a fleet change stance anywhere, even in deep space', () => {
    const state = game(8);
    const fleet = fleetOf(state, 0);
    const order: Order = { type: 'stance', fleet: fleet.id, retreat: 'losing', target: 'unarmed' };
    expect(validateOrders(viewFor(state, 0), [order])).toEqual([]);
    expect(fleetOf(resolveTurn(state, { 0: [order] }).state, 0).stance).toEqual({
      target: 'unarmed',
      retreat: 'losing',
    });
  });
});

describe('colony attacks', () => {
  const besiege = (state: GameState, attackers: Ship[]) => {
    const colony = state.colonies[0]!;
    const star = state.map.stars.find((s) => s.id === colony.star)!;
    const enemy = fleetOf(state, colony.owner === 0 ? 1 : 0);
    let s = withFleet(state, enemy.id, { hex: star.hex, ships: attackers });
    s = { ...s, fleets: s.fleets.filter((f) => f.owner !== colony.owner) };
    return { state: s, attacker: enemy };
  };

  it('conquers an undefended colony and hands its Output to the conqueror', () => {
    const { state, attacker } = besiege(colonyAt(game(9), 1), ships('frigate', 1));
    const order: Order = { type: 'attack', fleet: attacker.id, colony: 'cx' };
    expect(validateOrders(viewFor(state, 0), [order])).toEqual([]);
    const { state: next, events } = resolveTurn(state, { 0: [order] });
    expect(next.colonies[0]).toEqual(expect.objectContaining({ owner: 1, controller: 0 }));
    expect(events).toContainEqual(
      expect.objectContaining({ type: 'colonyAttacked', conquered: true }),
    );
  });

  it('must destroy every battery first, and batteries shoot back', () => {
    const base = colonyAt(game(10), 1, { batteries: { defense: 0, heavy: 0, fortress: 3 } });
    const { state, attacker } = besiege(base, ships('frigate', 2));
    const { state: next } = resolveTurn(state, {
      0: [{ type: 'attack', fleet: attacker.id, colony: 'cx' }],
    });
    expect(next.colonies[0]!.controller).toBe(1);
    expect(next.colonies[0]!.batteries.fortress).toBe(3);
    expect(sum(next, 0)).toBe(0);
  });

  it('weakens every shot at a shielded colony by one class', () => {
    const base = colonyAt(game(11), 1, {
      batteries: { defense: 2, heavy: 0, fortress: 0 },
      shield: true,
    });
    const { state, attacker } = besiege(base, ships('frigate', 4));
    const { state: next } = resolveTurn(state, {
      0: [{ type: 'attack', fleet: attacker.id, colony: 'cx' }],
    });
    expect(next.colonies[0]!.batteries.defense).toBe(2);
    expect(next.colonies[0]!.controller).toBe(1);
  });

  it('lets only a Cruiser or bigger take a shielded colony', () => {
    const base = colonyAt(game(11), 1, { shield: true });
    const frigates = besiege(base, ships('frigate', 4));
    const held = resolveTurn(frigates.state, {
      0: [{ type: 'attack', fleet: frigates.attacker.id, colony: 'cx' }],
    }).state;
    expect(held.colonies[0]!.controller).toBe(1);
    const cruiser = besiege(base, [...ships('frigate', 1), ...ships('cruiser', 1)]);
    const taken = resolveTurn(cruiser.state, {
      0: [{ type: 'attack', fleet: cruiser.attacker.id, colony: 'cx' }],
    }).state;
    expect(taken.colonies[0]!.controller).toBe(0);
  });

  it('besieges a colony while enemy warships sit in its system', () => {
    let { state } = besiege(colonyAt(game(12), 1), ships('frigate', 1));
    while (state.turn % 4 !== 0) state = { ...state, turn: state.turn + 1 };
    const errors = validateOrders(viewFor(state, 1), [
      { type: 'build', colony: 'cx', items: { frigate: 1 } },
    ]);
    expect(errors.join()).toMatch(/besieged/);
    expect(
      validateOrders(viewFor(state, 1), [{ type: 'build', colony: 'cx', items: { industry: 1 } }]),
    ).toEqual([]);
  });

  it('returns a conquered colony to its owner once the garrison leaves', () => {
    const { state, attacker } = besiege(colonyAt(game(13), 1), ships('frigate', 1));
    let next = resolveTurn(state, {
      0: [{ type: 'attack', fleet: attacker.id, colony: 'cx' }],
    }).state;
    expect(next.colonies[0]!.controller).toBe(0);
    next = { ...next, fleets: next.fleets.filter((f) => f.owner !== 0) };
    const { state: after, events } = resolveTurn(next, {});
    expect(after.colonies[0]!.controller).toBe(1);
    expect(events).toContainEqual(expect.objectContaining({ type: 'reverted', colony: 'cx' }));
  });

  it('hides colony defenses from other players', () => {
    const state = colonyAt(game(14), 1, { batteries: { defense: 2, heavy: 1, fortress: 0 } });
    const star = state.map.stars.find((s) => s.id === state.colonies[0]!.star)!;
    const seen = withFleet(state, fleetOf(state, 0).id, { hex: star.hex });
    expect(viewFor(seen, 0).colonies[0]!.batteries).toBeNull();
    expect(viewFor(seen, 1).colonies[0]!.batteries).toEqual({ defense: 2, heavy: 1, fortress: 0 });
  });
});
