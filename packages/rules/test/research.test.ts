import { describe, expect, it } from 'vitest';
import {
  type Colony,
  canTakeOrders,
  fleetSpeed,
  type GameState,
  industryCap,
  NO_BATTERIES,
  NO_RESEARCH,
  type Order,
  payResearch,
  populationCap,
  type Research,
  researchBlocker,
  resolveTurn,
  type Ship,
  type ShipType,
  supplyRange,
  type TechId,
  techCost,
  validateOrders,
  viewFor,
} from '../src';
import { explored, fleetOf, game, offStarNeighbour, settleableStar, withFleet } from './helpers';

const owning = (...owned: TechId[]): Research => ({ owned, progress: {} });

const withTech = (state: GameState, player: number, ...owned: TechId[]): GameState => ({
  ...state,
  players: state.players.map((p) => (p.id === player ? { ...p, research: owning(...owned) } : p)),
});

const producing = (population = 40, extra: Partial<Colony>[] = []): GameState => {
  const base = game();
  const { star, planet } = settleableStar(base);
  const colony = (id: string, changes: Partial<Colony> = {}): Colony => ({
    id,
    owner: 0,
    controller: 0,
    star: star.id,
    planet,
    population,
    industry: 0,
    batteries: NO_BATTERIES,
    shield: false,
    ...changes,
  });
  return {
    ...explored(base, 0, star),
    turn: 4,
    colonies: [colony('cx'), ...extra.map((c, i) => colony(`cy${i}`, c))],
  };
};

const build = (
  colony: string,
  items: Extract<Order, { type: 'build' }>['items'],
  research?: Extract<Order, { type: 'build' }>['research'],
): Order => ({ type: 'build', colony, items, ...(research ? { research } : {}) });

describe('the research tree', () => {
  it('opens level 1 to everyone and each later level after one tech from the level below', () => {
    expect(researchBlocker(NO_RESEARCH, 'ionDrive')).toBeNull();
    expect(researchBlocker(NO_RESEARCH, 'fusionDrive')).toMatch(/level 1 drives/);
    expect(researchBlocker(owning('scoutEngines'), 'fusionDrive')).toBeNull();
    expect(researchBlocker(owning('ionDrive'), 'ionDrive')).toMatch(/already/);
  });

  it('enforces prerequisites, including cross-track links', () => {
    expect(researchBlocker(owning('supplyRelays'), 'freeRange')).toMatch(/Ion Drive/);
    expect(researchBlocker(owning('cruiser'), 'dreadnought')).toMatch(/Advanced Industry/);
    expect(researchBlocker(owning('cruiser', 'advancedIndustry'), 'dreadnought')).toBeNull();
  });

  it('discounts a technology after its related one', () => {
    expect(techCost(owning('scoutEngines'), 'fusionDrive')).toBe(60);
    expect(techCost(owning('ionDrive'), 'fusionDrive')).toBe(45);
  });

  it('pools payments and completes a technology once it is paid in full', () => {
    const half = payResearch(NO_RESEARCH, [{ ionDrive: 10 }, { ionDrive: 5 }]);
    expect(half.completed).toEqual([]);
    expect(half.research.progress).toEqual({ ionDrive: 15 });
    const done = payResearch(half.research, [{ ionDrive: 15 }]);
    expect(done.completed).toEqual(['ionDrive']);
    expect(done.research).toEqual({ owned: ['ionDrive'], progress: {} });
  });
});

describe('technology effects', () => {
  const scouts: { type: ShipType }[] = [{ type: 'scout' }];
  const mixed: { type: ShipType }[] = [{ type: 'scout' }, { type: 'frigate' }];

  it('raises fleet speed with drives, and Scout Engines only for scout-only fleets', () => {
    expect(fleetSpeed(NO_RESEARCH, mixed)).toBe(2);
    expect(fleetSpeed(owning('ionDrive'), mixed)).toBe(3);
    expect(fleetSpeed(owning('ionDrive', 'fusionDrive', 'warpDrive'), mixed)).toBe(6);
    expect(fleetSpeed(owning('scoutEngines'), scouts)).toBe(3);
    expect(fleetSpeed(owning('scoutEngines'), mixed)).toBe(2);
  });

  it('extends supply range, population caps and the Industry cap', () => {
    expect(supplyRange(NO_RESEARCH)).toBe(8);
    expect(supplyRange(owning('supplyRelays'))).toBe(12);
    expect(supplyRange(owning('ionDrive', 'freeRange'))).toBe(Infinity);
    const planet = { habitability: 'prime', cap: 60, rich: false } as const;
    expect(populationCap(owning('habitat'), planet)).toBe(75);
    expect(populationCap(owning('habitat', 'deepHabitat'), planet)).toBe(90);
    expect(industryCap(NO_RESEARCH, 10)).toBe(10);
    expect(industryCap(owning('advancedIndustry'), 10)).toBe(20);
    expect(industryCap(owning('automatedIndustry'), 10)).toBe(Infinity);
  });

  it('lets fleets in deep space take orders with Subspace Comms', () => {
    let state = game();
    const fleet = fleetOf(state, 0);
    state = withFleet(state, fleet.id, { hex: offStarNeighbour(state, fleetOf(state, 0).hex) });
    const moved = fleetOf(state, 0);
    expect(canTakeOrders(viewFor(state, 0), moved)).toBe(false);
    expect(canTakeOrders(viewFor(withTech(state, 0, 'subspaceComms'), 0), moved)).toBe(true);
  });

  it('lets Transports settle Barren worlds with Barren Settlement', () => {
    let state = game();
    const star = state.map.stars.find((s) =>
      viewFor(explored(state, 0, s), 0).systems[s.id]!.some((p) => p.habitability === 'barren'),
    )!;
    state = explored(state, 0, star);
    state = withFleet(state, fleetOf(state, 0).id, { hex: star.hex });
    const planet = viewFor(state, 0).systems[star.id]!.findIndex(
      (p) => p.habitability === 'barren',
    );
    const order: Order = {
      type: 'unload',
      fleet: fleetOf(state, 0).id,
      target: { star: star.id, planet },
      count: 2,
    };
    expect(validateOrders(viewFor(state, 0), [order]).join()).toMatch(/Barren Settlement/);
    expect(validateOrders(viewFor(withTech(state, 0, 'barrenSettlement'), 0), [order])).toEqual([]);
  });
});

describe('paying for research', () => {
  it('counts research against the colony Output', () => {
    const state = producing(10);
    const errors = validateOrders(viewFor(state, 0), [build('cx', {}, { ionDrive: 30 })]);
    expect(errors.join()).toMatch(/Output/);
  });

  it('rejects research the player cannot start yet and overpayment', () => {
    const view = viewFor(producing(), 0);
    expect(validateOrders(view, [build('cx', {}, { fusionDrive: 5 })]).join()).toMatch(/level 1/);
    expect(validateOrders(view, [build('cx', {}, { scoutEngines: 11 })]).join()).toMatch(
      /only 10 more/,
    );
  });

  it('carries partial payments over to the next Production phase', () => {
    let state = producing();
    state = resolveTurn(state, { 0: [build('cx', {}, { ionDrive: 20 })] }).state;
    expect(state.players[0]!.research).toEqual({ owned: [], progress: { ionDrive: 20 } });
    state = { ...state, turn: 8 };
    const view = viewFor(state, 0);
    expect(validateOrders(view, [build('cx', {}, { ionDrive: 11 })]).join()).toMatch(/10 more/);
    const { state: next, events } = resolveTurn(state, {
      0: [build('cx', {}, { ionDrive: 10 })],
    });
    expect(next.players[0]!.research.owned).toEqual(['ionDrive']);
    expect(events).toContainEqual({ type: 'researched', owner: 0, tech: 'ionDrive' });
  });

  it('pools payments from several colonies', () => {
    const state = producing(20, [{}]);
    const orders = [build('cx', {}, { cruiser: 15 }), build('cy0', {}, { cruiser: 15 })];
    expect(validateOrders(viewFor(state, 0), orders)).toEqual([]);
    const next = resolveTurn(state, { 0: orders }).state;
    expect(next.players[0]!.research.owned).toEqual(['cruiser']);
  });
});

describe('unlocked units', () => {
  it('needs the technology before building a unit', () => {
    const view = viewFor(producing(), 0);
    expect(validateOrders(view, [build('cx', { cruiser: 1 })]).join()).toMatch(/needs Cruiser/);
    expect(validateOrders(view, [build('cx', { defense: 1 })]).join()).toMatch(/Defense Battery/);
  });

  it('can build a unit in the phase its technology is completed', () => {
    const state = producing(60);
    const order = build('cx', { cruiser: 1, defense: 2 }, { cruiser: 30, defenseBattery: 15 });
    expect(validateOrders(viewFor(state, 0), [order])).toEqual([]);
    const next = resolveTurn(state, { 0: [order] }).state;
    const ships = next.fleets.flatMap((f) => (f.owner === 0 ? f.ships : []));
    expect(ships.filter((s) => s.type === 'cruiser')).toHaveLength(1);
    expect(next.colonies[0]!.batteries).toEqual({ defense: 2, heavy: 0, fortress: 0 });
  });

  it('builds at most one Planetary Shield per colony', () => {
    let state = withTech(producing(60), 0, 'planetaryShield');
    expect(validateOrders(viewFor(state, 0), [build('cx', { shield: 2 })]).join()).toMatch(
      /one Planetary Shield/,
    );
    state = resolveTurn(state, { 0: [build('cx', { shield: 1 })] }).state;
    expect(state.colonies[0]!.shield).toBe(true);
    state = { ...state, turn: 8 };
    expect(validateOrders(viewFor(state, 0), [build('cx', { shield: 1 })]).join()).toMatch(
      /one Planetary Shield/,
    );
  });

  it('lets Advanced Industry raise the Industry cap', () => {
    const state = producing(10);
    const order = build('cx', { industry: 2 });
    const capped = { ...state, colonies: [{ ...state.colonies[0]!, industry: 10 }] };
    expect(validateOrders(viewFor(capped, 0), [order]).join()).toMatch(/Industry/);
    expect(validateOrders(viewFor(withTech(capped, 0, 'advancedIndustry'), 0), [order])).toEqual(
      [],
    );
  });
});

describe('combat technologies', () => {
  let serial = 0;
  const ships = (type: ShipType, n: number): Ship[] =>
    Array.from({ length: n }, () => ({ id: `r${serial++}`, type, loaded: false }));

  const battle = (seed: number, tech: Partial<Record<0 | 1, TechId[]>>) => {
    let state = game(seed);
    const { star } = settleableStar(state);
    state = explored(explored(state, 0, star), 1, star);
    state = withFleet(state, fleetOf(state, 0).id, { hex: star.hex, ships: ships('cruiser', 40) });
    state = withFleet(state, fleetOf(state, 1).id, { hex: star.hex, ships: ships('cruiser', 40) });
    state = withTech(withTech(state, 0, ...(tech[0] ?? [])), 1, ...(tech[1] ?? []));
    const next = resolveTurn(state, {}).state;
    const count = (owner: number) =>
      next.fleets.filter((f) => f.owner === owner).flatMap((f) => f.ships).length;
    return [count(0), count(1)] as const;
  };
  const totals = (tech: Partial<Record<0 | 1, TechId[]>>): [number, number] => {
    const runs = [1, 2, 3, 4, 5].map((seed) => battle(seed, tech));
    return [runs.reduce((sum, r) => sum + r[0], 0), runs.reduce((sum, r) => sum + r[1], 0)];
  };

  it('Fire Control wins battles between otherwise equal fleets', () => {
    const [mine, theirs] = totals({ 0: ['fireControl'] });
    expect(mine).toBeGreaterThan(totals({})[0] + 40);
    expect(theirs).toBe(0);
  });

  it('Hardened Hulls win battles between otherwise equal fleets', () => {
    const [mine, theirs] = totals({ 1: ['hardenedHulls'] });
    expect(theirs).toBeGreaterThan(totals({})[1] + 40);
    expect(mine).toBe(0);
  });

  it('Fire Control cancels Hardened Hulls', () => {
    expect(totals({ 0: ['fireControl'], 1: ['hardenedHulls'] })).toEqual(
      totals({ 0: ['fireControl'] }),
    );
  });
});
