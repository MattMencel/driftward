import { createGame, type Fleet, type GameView, ownFleets, viewFor } from '@driftward/rules';
import { describe, expect, it } from 'vitest';
import { fleetWheel, systemWheel, type WheelItem } from '../src/wheels';

const view = viewFor(createGame({ players: 2, seed: 1 }), 0);
const star = view.map.stars[0]!;
const base = ownFleets(view)[0]!;
const at = (id: string, ships = base.ships): Fleet => ({
  ...base,
  id,
  ships,
  hex: star.hex,
  route: [],
});

const find = (items: readonly WheelItem[], label: string) => items.find((i) => i.label === label);

describe('fleetWheel', () => {
  it('offers nothing to a fleet in deep space', () => {
    const lost = { ...at('f1'), hex: { q: -40, r: -40 } };
    expect(fleetWheel(view, lost, [lost], [], false)).toEqual([]);
  });

  it('greys out Merge with a reason when the fleet is alone', () => {
    const f = at('f1');
    expect(find(fleetWheel(view, f, [f], [], false), 'Merge')).toMatchObject({
      disabled: 'no other fleet here',
    });
  });

  it('lists the other fleets in the hex to merge, and toggles a merge order', () => {
    const a = at('a');
    const b = at('b');
    const merge = find(fleetWheel(view, a, [a, b], [], false), 'Merge');
    expect(merge?.kind).toBe('group');
    const item = merge?.kind === 'group' ? merge.children[0] : undefined;
    expect(item).toMatchObject({
      label: 'b',
      effect: { do: 'orders', orders: [{ type: 'merge', fleets: ['a', 'b'] }] },
    });
  });

  it('greys out Split for a single ship', () => {
    const f = at('f1', base.ships.slice(0, 1));
    expect(find(fleetWheel(view, f, [f], [], false), 'Split')).toMatchObject({
      disabled: 'only one ship',
    });
  });

  it('offers Undo split on a fleet born from a split this turn', () => {
    const f = at('f1+1');
    const split = { type: 'split' as const, fleet: 'f1', ships: [], as: 'f1+1' };
    const undo = find(fleetWheel(view, f, [f], [split], false), 'Undo split');
    expect(undo).toMatchObject({ effect: { do: 'orders', orders: [] } });
  });

  it('greys out Hold without a route to stop on', () => {
    const f = at('f1');
    expect(find(fleetWheel(view, f, [f], [], false), 'Hold')).toMatchObject({
      disabled: 'no route to hold',
    });
  });

  it('turns Sleep into Wake for a sleeping fleet', () => {
    const f = at('f1');
    expect(find(fleetWheel(view, f, [f], [], true), 'Wake')).toMatchObject({
      effect: { do: 'sleep' },
    });
  });

  it('marks the current stance as active', () => {
    const f = at('f1');
    const stance = find(fleetWheel(view, f, [f], [], false), 'Stance');
    const active =
      stance?.kind === 'group'
        ? stance.children.filter((c) => c.kind === 'action' && c.active)
        : [];
    expect(active.map((a) => a.label)).toHaveLength(2);
  });
});

describe('systemWheel', () => {
  const colony = {
    id: 'c1',
    owner: 0,
    controller: 0,
    star: star.id,
    planet: 0,
    population: 20,
    industry: 0,
    batteries: { defense: 0, heavy: 0, fortress: 0 },
    shield: false,
    lastSeen: 4,
  };
  const held = (turn: number): GameView => ({
    ...view,
    turn,
    fleets: [],
    colonies: [colony],
    systems: { ...view.systems, [star.id]: [{ habitability: 'prime', cap: 60, rich: false }] },
  });

  it('offers only Details on a star without a colony of yours', () => {
    expect(systemWheel(view, star.id, [], []).map((i) => i.label)).toEqual(['Details']);
  });

  it('closes building outside Production turns', () => {
    expect(find(systemWheel(held(5), star.id, [], []), 'Ships')).toMatchObject({
      disabled: 'builds open on Production turns',
    });
  });

  it('adds one ship to the build order on a Production turn', () => {
    const ships = find(systemWheel(held(4), star.id, [], []), 'Ships');
    const frigate =
      ships?.kind === 'group'
        ? ships.children.find((c) => c.label.startsWith('Frigate'))
        : undefined;
    expect(frigate).toMatchObject({
      effect: { do: 'orders', orders: [{ type: 'build', colony: 'c1', items: { frigate: 1 } }] },
    });
  });

  it('names the technology a locked unit needs', () => {
    const ships = find(systemWheel(held(4), star.id, [], []), 'Ships');
    const cruiser =
      ships?.kind === 'group'
        ? ships.children.find((c) => c.label.startsWith('Cruiser'))
        : undefined;
    expect(cruiser?.disabled).toMatch(/^needs /);
  });

  it('greys out research with an empty plan', () => {
    expect(find(systemWheel(held(4), star.id, [], []), 'Research')).toMatchObject({
      disabled: 'research plan is empty',
    });
  });
});
