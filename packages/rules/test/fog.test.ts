import { describe, expect, it } from 'vitest';
import {
  type Colony,
  createGame,
  distance,
  eventsFor,
  type GameState,
  NO_BATTERIES,
  neighbors,
  resolveTurn,
  type Ship,
  type ShipType,
  viewFor,
} from '../src';
import { explored, fleetOf, game, offStarNeighbour, settleableStar, withFleet } from './helpers';

const createThree = () => createGame({ players: 3, seed: 29 });

let serial = 0;
const ships = (type: ShipType, n: number): Ship[] =>
  Array.from({ length: n }, () => ({ id: `fog${serial++}`, type, loaded: type === 'transport' }));

const spaceNear = (state: GameState) => {
  const { star } = settleableStar(state);
  const a = offStarNeighbour(state, star.hex);
  const b = neighbors(a).find(
    (h) =>
      distance(h, star.hex) >= 1 &&
      !state.map.stars.some((s) => s.hex.q === h.q && s.hex.r === h.r) &&
      h.q + h.r / 2 >= 0,
  )!;
  return { star, a, b };
};

describe('how much a sighting reveals', () => {
  it('shows only a size band without a Scout nearby', () => {
    let state = game(21);
    const { a, b } = spaceNear(state);
    state = withFleet(state, fleetOf(state, 0).id, { hex: a, ships: ships('frigate', 2) });
    state = withFleet(state, fleetOf(state, 1).id, { hex: b, ships: ships('frigate', 5) });
    const enemy = viewFor(state, 0).fleets.find((f) => f.owner === 1)!;
    expect(enemy.ships).toBeNull();
    expect(enemy.size).toBe('medium');
  });

  it('shows exact ships to a nearby Scout', () => {
    let state = game(22);
    const { a, b } = spaceNear(state);
    state = withFleet(state, fleetOf(state, 0).id, { hex: a, ships: ships('scout', 1) });
    state = withFleet(state, fleetOf(state, 1).id, { hex: b, ships: ships('frigate', 5) });
    expect(viewFor(state, 0).fleets.find((f) => f.owner === 1)!.ships).toHaveLength(5);
  });

  it('shows exact ships to a fleet at the same star', () => {
    let state = game(23);
    const { star } = settleableStar(state);
    state = withFleet(state, fleetOf(state, 0).id, { hex: star.hex, ships: ships('transport', 1) });
    state = withFleet(state, fleetOf(state, 1).id, { hex: star.hex, ships: ships('scout', 12) });
    const enemy = viewFor(state, 0).fleets.find((f) => f.owner === 1)!;
    expect(enemy.ships).toHaveLength(12);
    expect(enemy.size).toBe('large');
  });
});

describe('memory', () => {
  it('leaves a ghost where an enemy fleet was last seen, until that hex is seen empty', () => {
    let state = game(24);
    const { a, b } = spaceNear(state);
    const far = state.players[1]!.entry;
    state = withFleet(state, fleetOf(state, 0).id, { hex: a, ships: ships('frigate', 1) });
    state = withFleet(state, fleetOf(state, 1).id, { hex: b, ships: ships('frigate', 1) });
    state = resolveTurn(state, {}).state;
    state = withFleet(state, fleetOf(state, 1).id, { hex: far });
    const turn = state.turn;
    state = withFleet(state, fleetOf(state, 0).id, { hex: state.players[0]!.entry });
    const ghost = viewFor(state, 0).ghosts.find((g) => g.owner === 1);
    expect(ghost).toEqual(expect.objectContaining({ hex: b }));
    expect(ghost!.turn).toBeLessThan(turn);
    state = withFleet(state, fleetOf(state, 0).id, { hex: a });
    expect(viewFor(state, 0).ghosts).toEqual([]);
  });

  it('shows an enemy colony at an unexplored star only as presence', () => {
    let state = game(25);
    const { star, planet } = settleableStar(state);
    const colony: Colony = {
      id: 'cz',
      owner: 1,
      controller: 1,
      star: star.id,
      planet,
      population: 10,
      industry: 3,
      batteries: NO_BATTERIES,
      shield: false,
    };
    state = { ...state, colonies: [colony] };
    state = withFleet(state, fleetOf(state, 0).id, { hex: offStarNeighbour(state, star.hex) });
    const view = viewFor(state, 0);
    expect(view.colonies).toEqual([]);
    expect(view.presence).toEqual([expect.objectContaining({ star: star.id, owner: 1 })]);
    const after = viewFor(explored(state, 0, star), 0);
    expect(after.colonies).toEqual([
      expect.objectContaining({ id: 'cz', population: 10, industry: null, batteries: null }),
    ]);
  });

  it('remembers the batteries an attack ran into', () => {
    let state = game(26);
    const { star, planet } = settleableStar(state);
    const colony: Colony = {
      id: 'cb',
      owner: 1,
      controller: 1,
      star: star.id,
      planet,
      population: 10,
      industry: 0,
      batteries: { defense: 0, heavy: 0, fortress: 2 },
      shield: false,
    };
    state = explored({ ...state, colonies: [colony] }, 0, star);
    state = withFleet(state, fleetOf(state, 0).id, {
      hex: star.hex,
      ships: ships('dreadnought', 1),
    });
    state = { ...state, fleets: state.fleets.filter((f) => f.owner === 0) };
    state = resolveTurn(state, {
      0: [{ type: 'attack', fleet: fleetOf(state, 0).id, colony: 'cb' }],
    }).state;
    const seen = viewFor(state, 0).colonies.find((c) => c.id === 'cb');
    expect(seen?.batteries).toEqual(state.colonies[0]!.batteries);
  });
});

describe('battle reports', () => {
  it('shows participants the forces, and nearby players only that a battle happened', () => {
    let state = game(27);
    const { star } = settleableStar(state);
    state = explored(explored(state, 0, star), 1, star);
    state = withFleet(state, fleetOf(state, 0).id, { hex: star.hex, ships: ships('cruiser', 2) });
    state = withFleet(state, fleetOf(state, 1).id, { hex: star.hex, ships: ships('frigate', 2) });
    const { events } = resolveTurn(state, {});
    const battle = eventsFor(events, 0).find((e) => e.type === 'battle');
    expect(battle).toEqual(
      expect.objectContaining({
        forces: expect.arrayContaining([{ owner: 1, ships: { frigate: 2 } }]),
      }),
    );
  });

  it('tells a witness within scanner range only that a battle happened', () => {
    let state = createThree();
    const { star } = settleableStar(state);
    state = withFleet(state, fleetOf(state, 0).id, { hex: star.hex, ships: ships('cruiser', 2) });
    state = withFleet(state, fleetOf(state, 1).id, { hex: star.hex, ships: ships('frigate', 2) });
    state = withFleet(state, fleetOf(state, 2).id, {
      hex: offStarNeighbour(state, star.hex),
      ships: ships('scout', 1),
    });
    const { events } = resolveTurn(state, {});
    const seen = eventsFor(events, 2);
    expect(seen).toContainEqual({ type: 'battleWitnessed', star: star.id });
    expect(seen.some((e) => e.type === 'destroyed')).toBe(false);
  });
});

describe('Scout sensing', () => {
  it('reveals planet counts, not planets, at unexplored stars near a Scout', () => {
    const state = resolveTurn(game(28), {}).state;
    const view = viewFor(state, 0);
    const near = state.map.stars.filter((s) => distance(s.hex, state.players[0]!.entry) <= 2);
    for (const star of near) {
      expect(view.sensed[star.id]).toBeTypeOf('number');
      expect(view.systems[star.id]).toBeUndefined();
    }
  });
});
