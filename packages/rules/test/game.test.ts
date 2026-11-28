import { describe, expect, it } from 'vitest';
import {
  createGame,
  distance,
  type GameState,
  neighbors,
  type Order,
  resolveTurn,
  STARTING_FLEET,
  validateOrders,
  viewFor,
} from '../src';
import {
  explored,
  fleetOf,
  game,
  nearStar,
  offStarNeighbour,
  settleableStar,
  withFleet,
} from './helpers';

const pass = (state: GameState, orders: Record<number, Order[]> = {}) => resolveTurn(state, orders);

describe('setup', () => {
  it('puts each starting fleet on its entry hex', () => {
    const state = createGame({ players: 4, seed: 9 });
    expect(state.fleets).toHaveLength(4);
    state.fleets.forEach((f, i) => {
      expect(f.hex).toEqual(state.players[i]!.entry);
      for (const [type, n] of Object.entries(STARTING_FLEET)) {
        expect(f.ships.filter((s) => s.type === type)).toHaveLength(n);
      }
    });
    expect(state.turn).toBe(1);
    expect(state.lastTurn).toBe(44);
  });

  it('rejects a game length that is not a multiple of 4', () => {
    expect(() => createGame({ players: 2, seed: 1, lastTurn: 30 })).toThrow();
  });

  it('is plain data that survives JSON', () => {
    const state = game();
    expect(JSON.parse(JSON.stringify(state))).toEqual(state);
  });
});

describe('order validation', () => {
  it('rejects unknown destinations and the star a fleet is leaving', () => {
    let state = game();
    const fleet = fleetOf(state, 0);
    const star = nearStar(state, 0);
    state = withFleet(state, fleet.id, { hex: star.hex });
    const view = viewFor(state, 0);
    expect(
      validateOrders(view, [{ type: 'move', fleet: fleet.id, destination: 'nowhere' }]),
    ).not.toEqual([]);
    expect(
      validateOrders(view, [{ type: 'move', fleet: fleet.id, destination: star.id }]).join(),
    ).toMatch(/leaving/);
  });

  it('keeps warships and transports inside supply range, but not scouts', () => {
    const state = game();
    const fleet = fleetOf(state, 0);
    const scouts = fleet.ships.filter((s) => s.type === 'scout').map((s) => s.id);
    const far = state.map.stars.find((s) => distance(s.hex, fleet.hex) >= 12)!;
    const view = viewFor(state, 0);
    expect(
      validateOrders(view, [{ type: 'move', fleet: fleet.id, destination: far.id }]).join(),
    ).toMatch(/supply/);
    expect(
      validateOrders(view, [{ type: 'move', fleet: fleet.id, destination: far.id, ships: scouts }]),
    ).toEqual([]);
  });

  it('gives no orders to a fleet in deep space', () => {
    let state = game();
    const fleet = fleetOf(state, 0);
    const star = nearStar(state, 0);
    const space = offStarNeighbour(state, star.hex);
    state = withFleet(state, fleet.id, { hex: space, destination: star.id, route: [star.hex] });
    const other = state.map.stars.find((s) => s.id !== star.id && distance(s.hex, space) <= 4)!;
    expect(
      validateOrders(viewFor(state, 0), [
        { type: 'move', fleet: fleet.id, destination: other.id },
      ]).join(),
    ).toMatch(/deep space/);
  });

  it('only allows building on Production turns', () => {
    const state = game();
    expect(
      validateOrders(viewFor(state, 0), [
        { type: 'build', colony: 'c1', items: { scout: 1 } },
      ]).join(),
    ).toMatch(/no Production phase/);
  });
});

describe('splitting', () => {
  it('splits a fleet at once so both halves take orders this turn', () => {
    const state = game();
    const fleet = fleetOf(state, 0);
    const scouts = fleet.ships.filter((s) => s.type === 'scout').map((s) => s.id);
    const star = nearStar(state, 0, 2);
    const orders: Order[] = [
      { type: 'split', fleet: fleet.id, ships: scouts, as: `${fleet.id}+1` },
      { type: 'move', fleet: `${fleet.id}+1`, destination: star.id },
      { type: 'stance', fleet: fleet.id, retreat: 'immediately' },
    ];
    expect(validateOrders(viewFor(state, 0), orders)).toEqual([]);
    const next = pass(state, { 0: orders }).state;
    const mine = next.fleets.filter((f) => f.owner === 0);
    expect(mine).toHaveLength(2);
    const parted = mine.find((f) => f.id !== fleet.id)!;
    expect(parted.id).toMatch(/^f\d+$/);
    expect(parted.ships.map((s) => s.id)).toEqual(scouts);
    expect(parted.destination).toBe(star.id);
    const stayed = mine.find((f) => f.id === fleet.id)!;
    expect(stayed.hex).toEqual(fleet.hex);
    expect(stayed.ships).toHaveLength(fleet.ships.length - scouts.length);
    expect(stayed.stance.retreat).toBe('immediately');
  });

  it('takes some but not all of a fleet', () => {
    const state = game();
    const fleet = fleetOf(state, 0);
    const view = viewFor(state, 0);
    const all = fleet.ships.map((s) => s.id);
    expect(
      validateOrders(view, [{ type: 'split', fleet: fleet.id, ships: all, as: 'x' }]).join(),
    ).toMatch(/some but not all/);
    expect(
      validateOrders(view, [{ type: 'split', fleet: fleet.id, ships: [], as: 'x' }]).join(),
    ).toMatch(/some but not all/);
    expect(
      validateOrders(view, [
        { type: 'split', fleet: fleetOf(state, 1).id, ships: ['s1'], as: 'x' },
      ]).join(),
    ).toMatch(/not your fleet/);
  });
});

describe('movement and exploration', () => {
  it('flies to its destination over several turns without new orders', () => {
    let state = game();
    const fleet = fleetOf(state, 0);
    const star = nearStar(state, 0, 4);
    state = pass(state, { 0: [{ type: 'move', fleet: fleet.id, destination: star.id }] }).state;
    expect(fleetOf(state, 0).destination).toBe(star.id);
    for (let i = 0; i < 6 && fleetOf(state, 0).destination; i++) state = pass(state).state;
    expect(fleetOf(state, 0).hex).toEqual(star.hex);
    expect(fleetOf(state, 0).destination).toBeNull();
    expect(state.players[0]!.explored).toContain(star.id);
  });

  it('stops a fleet that enters a star held by an enemy, and lets it hold there', () => {
    let state = game();
    const mine = fleetOf(state, 0);
    const nebula = new Set(state.map.nebulae.flat().map((h) => `${h.q},${h.r}`));
    const clear = (h: { q: number; r: number }) => !nebula.has(`${h.q},${h.r}`);
    const star = state.map.stars.find(
      (s) => clear(s.hex) && distance(s.hex, mine.hex) >= 3 && distance(s.hex, mine.hex) <= 6,
    )!;
    const before = offStarNeighbour(state, star.hex);
    const beyond = neighbors(star.hex).find((n) => distance(n, before) === 2 && clear(n))!;
    const scoutsOnly = (f: ReturnType<typeof fleetOf>) => f.ships.filter((s) => s.type === 'scout');
    state = explored(state, 0, star);
    state = withFleet(state, mine.id, {
      hex: before,
      destination: 'elsewhere',
      route: [star.hex, beyond],
      ships: scoutsOnly(mine),
    });
    state = withFleet(state, fleetOf(state, 1).id, {
      hex: star.hex,
      ships: scoutsOnly(fleetOf(state, 1)),
    });
    const { state: next, events } = pass(state);
    expect(fleetOf(next, 0).hex).toEqual(star.hex);
    expect(fleetOf(next, 0).route).toEqual([beyond]);
    expect(events).toContainEqual(expect.objectContaining({ type: 'moved', stoppedEarly: true }));
    const held = pass(next, { 0: [{ type: 'hold', fleet: mine.id }] }).state;
    expect(fleetOf(held, 0).hex).toEqual(star.hex);
    expect(fleetOf(held, 0).route).toEqual([]);
  });

  it('hides a fleet destination from other players', () => {
    let state = game();
    const fleet = fleetOf(state, 0);
    state = pass(state, {
      0: [{ type: 'move', fleet: fleet.id, destination: nearStar(state, 0, 4).id }],
    }).state;
    state = withFleet(state, fleetOf(state, 1).id, { hex: fleetOf(state, 0).hex });
    const enemyView = viewFor(state, 1).fleets.find((f) => f.owner === 0)!;
    expect(enemyView.destination).toBeNull();
    expect(enemyView.route).toEqual([]);
  });

  it('explores a star when a fleet ends there, never losing escorted ships', () => {
    let state = game();
    const fleet = fleetOf(state, 0);
    const star = nearStar(state, 0);
    state = withFleet(state, fleet.id, {
      hex: offStarNeighbour(state, star.hex),
      route: [star.hex],
      destination: star.id,
    });
    const { state: next, events } = pass(state);
    expect(next.players[0]!.explored).toContain(star.id);
    expect(viewFor(next, 0).systems[star.id]).toBeDefined();
    expect(viewFor(next, 1).systems[star.id]).toBeUndefined();
    expect(events.filter((e) => e.type === 'lost')).toEqual([]);
  });

  it('loses about 1 in 8 unescorted unarmed ships to exploration hazards', () => {
    let lost = 0;
    let sent = 0;
    for (let seed = 1; seed <= 60; seed++) {
      let state = game(seed);
      const fleet = fleetOf(state, 0);
      const star = nearStar(state, 0);
      const unarmed = fleet.ships.filter((s) => s.type !== 'frigate');
      state = withFleet(state, fleet.id, {
        hex: offStarNeighbour(state, star.hex),
        ships: unarmed,
        route: [star.hex],
        destination: star.id,
      });
      const { events } = pass(state);
      sent += unarmed.length;
      lost += events.filter((e) => e.type === 'lost').length;
    }
    expect(lost / sent).toBeGreaterThan(0.09);
    expect(lost / sent).toBeLessThan(0.16);
  });
});

describe('colonies and production', () => {
  const colonised = () => {
    let state = game();
    const { star, planet } = settleableStar(state);
    state = explored(state, 0, star);
    state = withFleet(state, fleetOf(state, 0).id, { hex: star.hex });
    const result = pass(state, {
      0: [
        {
          type: 'unload',
          fleet: fleetOf(state, 0).id,
          target: { star: star.id, planet },
          count: 20,
        },
      ],
    });
    return { ...result, star, planet };
  };

  it('founds a colony by unloading transports', () => {
    const { state, events, star, planet } = colonised();
    expect(state.colonies).toEqual([
      expect.objectContaining({ owner: 0, star: star.id, planet, population: 20, industry: 0 }),
    ]);
    expect(events).toContainEqual(
      expect.objectContaining({ type: 'unloaded', founded: true, count: 20 }),
    );
    expect(fleetOf(state, 0).ships.filter((s) => s.type === 'transport')).toHaveLength(10);
  });

  it('leaves unloading transports behind when the rest of the fleet flies on', () => {
    let state = game();
    const { star, planet } = settleableStar(state);
    state = explored(state, 0, star);
    const fleet = fleetOf(state, 0);
    const onward = offStarNeighbour(state, star.hex);
    state = withFleet(state, fleet.id, { hex: star.hex, route: [onward] });
    const orders: Order[] = [
      { type: 'unload', fleet: fleet.id, target: { star: star.id, planet }, count: 20 },
    ];
    expect(validateOrders(viewFor(state, 0), orders)).toEqual([]);
    const { state: next, events } = pass(state, { 0: orders });
    expect(events).toContainEqual(
      expect.objectContaining({ type: 'unloaded', founded: true, count: 20 }),
    );
    const mine = next.fleets.filter((f) => f.owner === 0);
    expect(mine).toHaveLength(1);
    expect(mine[0]!.hex).toEqual(onward);
    expect(mine[0]!.ships.filter((s) => s.type === 'transport')).toHaveLength(10);
  });

  it('shares the transports aboard between unload orders', () => {
    let state = game();
    const { star, planet } = settleableStar(state);
    state = explored(state, 0, star);
    const fleet = fleetOf(state, 0);
    state = withFleet(state, fleet.id, { hex: star.hex });
    const other = planet === 0 ? 1 : 0;
    const unload = (to: number, count: number): Order => ({
      type: 'unload',
      fleet: fleet.id,
      target: { star: star.id, planet: to },
      count,
    });
    const view = viewFor(state, 0);
    expect(validateOrders(view, [unload(planet, 20), unload(other, 20)]).join()).toMatch(
      /only 30 transports/,
    );
    expect(validateOrders(view, [unload(planet, 20), unload(other, 10)]).join()).not.toMatch(
      /only 30 transports/,
    );
  });

  it('refuses both players when they unload onto the same planet in one turn', () => {
    let state = game();
    const { star, planet } = settleableStar(state);
    state = explored(explored(state, 0, star), 1, star);
    state = withFleet(
      withFleet(state, fleetOf(state, 0).id, { hex: star.hex }),
      fleetOf(state, 1).id,
      { hex: star.hex },
    );
    const target = { star: star.id, planet };
    const { state: next, events } = pass(state, {
      0: [{ type: 'unload', fleet: fleetOf(state, 0).id, target, count: 5 }],
      1: [{ type: 'unload', fleet: fleetOf(state, 1).id, target, count: 5 }],
    });
    expect(next.colonies).toEqual([]);
    expect(events.filter((e) => e.type === 'unloadFailed')).toHaveLength(2);
  });

  it('grows, earns Output and builds on a Production turn', () => {
    let { state } = colonised();
    state = pass(pass(state).state).state;
    expect(state.turn).toBe(4);
    const colony = state.colonies[0]!;
    const view = viewFor(state, 0);
    const planet = view.systems[colony.star]![colony.planet]!;
    const grown =
      colony.population + Math.floor(colony.population / (planet.habitability === 'prime' ? 4 : 8));
    const order: Order = { type: 'build', colony: colony.id, items: { frigate: 1, transport: 2 } };
    expect(validateOrders(view, [order])).toEqual([]);
    const { state: next, events } = pass(state, { 0: [order] });
    expect(next.colonies[0]!.population).toBe(Math.min(grown - 2, planet.cap));
    expect(events).toContainEqual(expect.objectContaining({ type: 'produced', colony: colony.id }));
    const built = next.fleets
      .filter((f) => f.owner === 0)
      .flatMap((f) => f.ships)
      .filter((s) => s.type === 'frigate');
    expect(built).toHaveLength(3);
  });

  it('rejects builds that cost more Output than the colony earns', () => {
    let { state } = colonised();
    state = pass(pass(state).state).state;
    const colony = state.colonies[0]!;
    expect(
      validateOrders(viewFor(state, 0), [
        { type: 'build', colony: colony.id, items: { frigate: 50 } },
      ]).join(),
    ).toMatch(/Output/);
  });
});

describe('game flow', () => {
  it('resolves the same orders the same way every time', () => {
    const state = game(77);
    const fleet = fleetOf(state, 0);
    const orders = {
      0: [{ type: 'move', fleet: fleet.id, destination: nearStar(state, 0).id } as Order],
    };
    expect(pass(state, orders)).toEqual(pass(state, orders));
  });

  it('scores the game after the last turn', () => {
    let state = game(5, 8);
    for (let t = 0; t < 8; t++) state = pass(state).state;
    expect(state.result).toEqual({ scores: [0, 0], winners: [0, 1], reason: 'turns' });
    expect(() => pass(state)).toThrow(/over/);
  });

  it('hides distant enemy fleets from a player view', () => {
    const state = game();
    const view = viewFor(state, 0);
    expect(view.fleets.map((f) => f.owner)).toEqual([0]);
  });
});
