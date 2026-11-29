import { NO_RESEARCH, type Order } from '@driftward/rules';
import { describe, expect, it } from 'vitest';
import { allocate, applyPlan, livePlan, planCapacity } from '../src/researchPlan';

const research = { owned: [], progress: { supplyRelays: 7 } } as const;

describe('allocate', () => {
  it('fills the plan from the top, colony by colony', () => {
    const out = allocate(
      research,
      ['supplyRelays', 'ionDrive'],
      [
        ['a', 10],
        ['b', 4],
      ],
    );
    expect(out).toEqual({ a: { supplyRelays: 8, ionDrive: 2 }, b: { ionDrive: 4 } });
  });

  it('never pays past what a technology still needs', () => {
    const out = allocate(research, ['supplyRelays'], [['a', 20]]);
    expect(out).toEqual({ a: { supplyRelays: 8 } });
  });

  it('gives nothing when the plan is empty', () => {
    expect(allocate(research, [], [['a', 5]])).toEqual({ a: {} });
  });
});

describe('livePlan', () => {
  it('drops researched and locked technologies', () => {
    const owned = { owned: ['ionDrive' as const], progress: {} };
    expect(livePlan(owned, ['ionDrive', 'fusionDrive', 'warpDrive', 'cruiser'])).toEqual([
      'fusionDrive',
      'cruiser',
    ]);
  });
});

describe('planCapacity', () => {
  it('is the Output the whole plan can still absorb', () => {
    expect(planCapacity(research, ['supplyRelays', 'courierDrives'])).toBe(18);
  });
});

describe('applyPlan', () => {
  it('rewrites research on every build order and keeps build items', () => {
    const orders: Order[] = [
      { type: 'build', colony: 'a', items: { frigate: 1 }, research: { cruiser: 3 } },
      { type: 'hold', fleet: 'f1' },
    ];
    const out = applyPlan(
      orders,
      NO_RESEARCH,
      ['ionDrive'],
      [
        ['a', 3],
        ['b', 2],
      ],
    );
    expect(out).toEqual([
      { type: 'hold', fleet: 'f1' },
      { type: 'build', colony: 'a', items: { frigate: 1 }, research: { ionDrive: 3 } },
      { type: 'build', colony: 'b', items: {}, research: { ionDrive: 2 } },
    ]);
  });

  it('drops a build order left with neither items nor research', () => {
    const orders: Order[] = [{ type: 'build', colony: 'a', items: {}, research: { ionDrive: 3 } }];
    expect(applyPlan(orders, NO_RESEARCH, ['ionDrive'], [['a', 0]])).toEqual([]);
  });
});
