import { describe, expect, it } from 'vitest';
import {
  type Colony,
  createGame,
  type GameState,
  NO_BATTERIES,
  type Order,
  resolveTurn,
  revealSystem,
  type Star,
  systemPlanets,
  validateOrders,
  viewFor,
} from '../src';
import { explored, withFleet } from './helpers';

const habitable = (state: GameState): { star: Star; planet: number }[] =>
  state.map.stars.flatMap((star) =>
    systemPlanets(revealSystem(state.decks, star), star.id)!.flatMap((p, planet) =>
      p.habitability === 'prime' || p.habitability === 'marginal' ? [{ star, planet }] : [],
    ),
  );

const revealed = (state: GameState, spots: { star: Star }[]): GameState =>
  spots.reduce((s, { star }) => explored(explored(s, 0, star), 1, star), state);

const twoColonies = (industry = 6): GameState => {
  const base = createGame({ players: 2, seed: 42 });
  const [a, b] = habitable(base);
  const colony = (id: string, changes: Partial<Colony>): Colony => ({
    id,
    owner: 0,
    controller: 0,
    star: a!.star.id,
    planet: a!.planet,
    population: 20,
    industry: 0,
    batteries: NO_BATTERIES,
    shield: false,
    ...changes,
  });
  return {
    ...revealed(base, [a!, b!]),
    turn: 4,
    colonies: [colony('ca', { industry }), colony('cb', { star: b!.star.id, planet: b!.planet })],
  };
};

const freightAt = (state: GameState) =>
  state.fleets.find((f) => f.owner === 0 && f.ships.some((s) => s.cargo === 'industry'))!;

describe('Industry transport', () => {
  it('loads Industry onto Transports, taking it from the colony', () => {
    const state = twoColonies();
    const order: Order = { type: 'build', colony: 'ca', items: { freight: 3 } };
    expect(validateOrders(viewFor(state, 0), [order])).toEqual([]);
    const next = resolveTurn(state, { 0: [order] }).state;
    expect(next.colonies.find((c) => c.id === 'ca')!.industry).toBe(3);
    expect(freightAt(next).ships.filter((s) => s.cargo === 'industry')).toHaveLength(3);
  });

  it("can't ship more Industry than the colony has, or from a conquered colony", () => {
    const state = twoColonies(2);
    const order: Order = { type: 'build', colony: 'ca', items: { freight: 3 } };
    expect(validateOrders(viewFor(state, 0), [order]).join()).toMatch(/only 2 Industry/);
    const conquered = {
      ...state,
      colonies: state.colonies.map((c) => (c.id === 'ca' ? { ...c, owner: 1 } : c)),
    };
    const ship: Order = { type: 'build', colony: 'ca', items: { freight: 1 } };
    expect(validateOrders(viewFor(conquered, 0), [ship]).join()).toMatch(/conquered/);
  });

  it('unloads Industry only onto its owner’s colony, within the Industry cap', () => {
    let state = resolveTurn(twoColonies(), {
      0: [{ type: 'build', colony: 'ca', items: { freight: 3 } }],
    }).state;
    const fleet = freightAt(state);
    const target = state.colonies.find((c) => c.id === 'ca')!;
    const unload = (count: number): Order => ({
      type: 'unload',
      fleet: fleet.id,
      target: { star: target.star, planet: target.planet },
      count,
      cargo: 'industry',
    });
    state = {
      ...state,
      colonies: state.colonies.map((c) => (c.id === 'ca' ? { ...c, population: 4 } : c)),
    };
    expect(validateOrders(viewFor(state, 0), [unload(2)]).join()).toMatch(/can't take 2/);
    expect(validateOrders(viewFor(state, 0), [unload(1)])).toEqual([]);
    const { state: next, events } = resolveTurn(state, { 0: [unload(1)] });
    expect(next.colonies.find((c) => c.id === 'ca')!.industry).toBe(4);
    expect(events).toContainEqual(
      expect.objectContaining({ type: 'unloaded', cargo: 'industry', count: 1 }),
    );
  });

  it("can't found a colony with Industry", () => {
    let state = resolveTurn(twoColonies(), {
      0: [{ type: 'build', colony: 'ca', items: { freight: 1 } }],
    }).state;
    const fleet = freightAt(state);
    const spot = habitable(state).find(
      ({ star, planet }) => !state.colonies.some((c) => c.star === star.id && c.planet === planet),
    )!;
    state = withFleet(revealed(state, [spot]), fleet.id, { hex: spot.star.hex });
    const order: Order = {
      type: 'unload',
      fleet: fleet.id,
      target: { star: spot.star.id, planet: spot.planet },
      count: 1,
      cargo: 'industry',
    };
    expect(validateOrders(viewFor(state, 0), [order]).join()).toMatch(/one of your colonies/);
  });

  it('keeps population transports separate from Industry transports', () => {
    const state = resolveTurn(twoColonies(), {
      0: [{ type: 'build', colony: 'ca', items: { freight: 2 } }],
    }).state;
    const fleet = freightAt(state);
    const colony = state.colonies.find((c) => c.id === 'ca')!;
    const order: Order = {
      type: 'unload',
      fleet: fleet.id,
      target: { star: colony.star, planet: colony.planet },
      count: 1,
    };
    expect(validateOrders(viewFor(state, 0), [order]).join()).toMatch(/0 transports carrying/);
  });
});

describe('sudden-death victory', () => {
  const populated = (goal: GameState['goal'], populations: [number, number]): GameState => {
    const base = { ...createGame({ players: 2, seed: 42 }), goal };
    const spots = habitable(base);
    const colony = (owner: number, population: number): Colony => ({
      id: `c${owner}`,
      owner,
      controller: owner,
      star: spots[owner]!.star.id,
      planet: spots[owner]!.planet,
      population,
      industry: 0,
      batteries: NO_BATTERIES,
      shield: false,
    });
    return {
      ...revealed(base, spots.slice(0, 2)),
      colonies: [colony(0, populations[0]), colony(1, populations[1])],
    };
  };

  it('ends the game when a player reaches the goal', () => {
    const state = populated({ kind: 'population', target: 100 }, [120, 50]);
    const { state: next, events } = resolveTurn(state, {});
    expect(next.result).toEqual(expect.objectContaining({ winners: [0], reason: 'goal' }));
    expect(events).toContainEqual(expect.objectContaining({ type: 'gameOver' }));
  });

  it('awards the player furthest past the goal when several reach it', () => {
    const state = populated({ kind: 'population', target: 100 }, [110, 140]);
    expect(resolveTurn(state, {}).state.result?.winners).toEqual([1]);
  });

  it('plays on while nobody has reached the goal', () => {
    const state = populated({ kind: 'population', target: 100 }, [90, 50]);
    expect(resolveTurn(state, {}).state.result).toBeNull();
  });

  it('counts controlled Prime worlds for a Prime goal', () => {
    const base = populated({ kind: 'prime', target: 1 }, [10, 10]);
    const primes = base.colonies.filter(
      (c) => systemPlanets(base.decks, c.star)![c.planet]!.habitability === 'prime',
    );
    expect(primes.length).toBeGreaterThan(0);
    const owner = primes[0]!.owner;
    const result = resolveTurn(
      { ...base, colonies: base.colonies.filter((c) => c.id === primes[0]!.id) },
      {},
    ).state.result;
    expect(result).toEqual(expect.objectContaining({ winners: [owner], reason: 'goal' }));
  });
});
