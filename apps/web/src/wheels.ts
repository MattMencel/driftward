import {
  type BuildItem,
  type Cargo,
  canTakeOrders,
  carrying,
  type Fleet,
  type GameView,
  has,
  industryCap,
  isProductionTurn,
  isWarship,
  type MergeOrder,
  nebulaSet,
  type Order,
  PRICES,
  type Stance,
  type Star,
  speedOf,
  starAt,
  stepsThisTurn,
} from '@driftward/rules';
import { colonyBudget, DEFENCE_ITEMS, SHIP_ITEMS } from './colonyBudget';
import {
  plannedRoute,
  setUnload,
  staying,
  unloadingCount,
  unloadsOf,
  without,
  withoutSplit,
} from './orderList';
import type { Plan } from './researchPlan';

export type Effect =
  | { readonly do: 'orders'; readonly orders: Order[] }
  | { readonly do: 'target' }
  | { readonly do: 'split' }
  | { readonly do: 'sleep' }
  | { readonly do: 'details' };

export type WheelItem =
  | {
      readonly kind: 'action';
      readonly label: string;
      readonly effect: Effect;
      readonly active?: boolean;
      readonly disabled?: string;
    }
  | {
      readonly kind: 'group';
      readonly label: string;
      readonly children: readonly WheelItem[];
      readonly disabled?: string;
    };

const ROMAN = ['I', 'II', 'III', 'IV', 'V'];

const sameHex = (a: Fleet['hex'], b: Fleet['hex']) => a.q === b.q && a.r === b.r;

const orders = (next: Order[]): Effect => ({ do: 'orders', orders: next });

const action = (
  label: string,
  effect: Effect,
  extra: { active?: boolean; disabled?: string | false } = {},
): WheelItem => ({
  kind: 'action',
  label,
  effect,
  ...(extra.active ? { active: true } : {}),
  ...(extra.disabled ? { disabled: extra.disabled } : {}),
});

const group = (label: string, children: WheelItem[], disabled?: string | false): WheelItem =>
  disabled ? { kind: 'group', label, children: [], disabled } : { kind: 'group', label, children };

export const cargoStars = (view: GameView, fleet: Fleet, list: Order[]): Star[] => {
  const route = plannedRoute(view, fleet, list);
  const steps = stepsThisTurn(route, speedOf(view, fleet.ships), nebulaSet(view.map));
  const end = starAt(view.map, steps > 0 ? route[steps - 1]! : fleet.hex);
  const here = starAt(view.map, fleet.hex);
  return [here, end].filter(
    (s, i, all): s is Star => !!s && all.findIndex((o) => o?.id === s.id) === i,
  );
};

const unloadItems = (view: GameView, fleet: Fleet, list: Order[], cargo: Cargo): WheelItem[] => {
  const aboard = carrying(fleet.ships, cargo).length;
  const free = aboard - unloadingCount(list, fleet.id, cargo);
  if (aboard === 0) return [];
  return cargoStars(view, fleet, list).flatMap((star) =>
    (view.systems[star.id] ?? []).flatMap((p, i) => {
      const colony = view.colonies.find((c) => c.star === star.id && c.planet === i);
      if (
        cargo === 'industry' &&
        !(colony?.owner === view.player && colony.controller === view.player)
      )
        return [];
      const target = { star: star.id, planet: i };
      const current =
        unloadsOf(list, fleet.id, cargo).find(
          (o) => o.target.star === star.id && o.target.planet === i,
        )?.count ?? 0;
      const room =
        cargo === 'industry' && colony
          ? industryCap(view.research, colony.population ?? 0) - (colony.industry ?? 0)
          : Number.POSITIVE_INFINITY;
      const count = Math.min(current + free, room);
      const blocked =
        cargo === 'population' &&
        p.habitability === 'barren' &&
        !has(view.research, 'pressureDomes')
          ? 'needs Pressure Domes'
          : count <= 0 && current === 0
            ? cargo === 'industry'
              ? 'no room for Industry'
              : 'every colonist is already unloading'
            : false;
      return [
        action(
          `${star.name} ${ROMAN[i] ?? i + 1} · ${p.habitability}`,
          orders(setUnload(list, fleet.id, cargo, target, current > 0 ? 0 : count)),
          { active: current > 0, disabled: blocked },
        ),
      ];
    }),
  );
};

const stanceItems = (fleet: Fleet, list: Order[]): WheelItem[] => {
  const pending = list.find((o) => o.type === 'stance' && o.fleet === fleet.id);
  const stance: Stance = {
    target: (pending?.type === 'stance' && pending.target) || fleet.stance.target,
    retreat: (pending?.type === 'stance' && pending.retreat) || fleet.stance.retreat,
  };
  const set = (change: Partial<Stance>) => {
    const next = { ...stance, ...change };
    const rest = without(list, 'stance', fleet.id);
    const same = next.target === fleet.stance.target && next.retreat === fleet.stance.retreat;
    return orders(same ? rest : [...rest, { type: 'stance', fleet: fleet.id, ...next }]);
  };
  return [
    action('Target warships', set({ target: 'warships' }), {
      active: stance.target === 'warships',
    }),
    action('Target unarmed', set({ target: 'unarmed' }), { active: stance.target === 'unarmed' }),
    action('Never retreat', set({ retreat: 'never' }), { active: stance.retreat === 'never' }),
    action('Retreat if losing', set({ retreat: 'losing' }), {
      active: stance.retreat === 'losing',
    }),
    action('Retreat at once', set({ retreat: 'immediately' }), {
      active: stance.retreat === 'immediately',
    }),
  ];
};

const mergeOf = (list: readonly Order[], into: string) =>
  list.find((o): o is MergeOrder => o.type === 'merge' && o.fleets[0] === into);

export const mergedInto = (list: readonly Order[], into: string): readonly string[] =>
  mergeOf(list, into)?.fleets.slice(1) ?? [];

export const toggleMerge = (list: Order[], into: string, id: string): Order[] => {
  const merge = mergeOf(list, into);
  const joined = mergedInto(list, into);
  const next = joined.includes(id) ? joined.filter((j) => j !== id) : [...joined, id];
  const rest = list.filter((o) => o !== merge);
  return next.length > 0 ? [...rest, { type: 'merge', fleets: [into, ...next] }] : rest;
};

export const fleetWheel = (
  view: GameView,
  fleet: Fleet,
  own: readonly Fleet[],
  list: Order[],
  asleep: boolean,
): WheelItem[] => {
  if (!canTakeOrders(view, fleet)) return [];
  const born = list.find((o) => o.type === 'split' && o.as === fleet.id);
  const moving = list.some((o) => o.type === 'move' && o.fleet === fleet.id);
  const holding = list.some((o) => o.type === 'hold' && o.fleet === fleet.id);
  const others = own.filter((f) => f.id !== fleet.id && sameHex(f.hex, fleet.hex));
  const joined = mergedInto(list, fleet.id);
  const toggle = (id: string) => orders(toggleMerge(list, fleet.id, id));
  const end = cargoStars(view, fleet, list).at(-1);
  const enemies = end
    ? view.colonies.filter((c) => c.star === end.id && c.controller !== view.player)
    : [];
  const armed = fleet.ships.some((s) => isWarship(s.type));
  const colonists = unloadItems(view, fleet, list, 'population');
  const freight = unloadItems(view, fleet, list, 'industry');

  return [
    action('Move', { do: 'target' }, { active: moving }),
    born
      ? action('Undo split', orders(withoutSplit(list, fleet.id)))
      : action(
          'Split',
          { do: 'split' },
          {
            disabled: staying(fleet, list).ships.length < 2 && 'only one ship',
          },
        ),
    group(
      'Merge',
      others.map((f) => action(f.id, toggle(f.id), { active: joined.includes(f.id) })),
      others.length === 0 && 'no other fleet here',
    ),
    action(
      holding ? 'Holding' : 'Hold',
      orders(
        holding ? without(list, 'hold', fleet.id) : [...list, { type: 'hold', fleet: fleet.id }],
      ),
      {
        active: holding,
        disabled:
          !holding &&
          (moving ? 'has a move order' : fleet.route.length === 0 && 'no route to hold'),
      },
    ),
    action(asleep ? 'Wake' : 'Sleep', { do: 'sleep' }),
    group(
      'Unload',
      [...colonists, ...freight.map((i) => ({ ...i, label: `Industry → ${i.label}` }))],
      colonists.length + freight.length === 0 &&
        (carrying(fleet.ships, 'population').length + carrying(fleet.ships, 'industry').length === 0
          ? 'no Transports aboard'
          : 'no explored planet here or at the end of the move'),
    ),
    group(
      'Attack',
      enemies.map((c) => {
        const active = list.some(
          (o) => o.type === 'attack' && o.fleet === fleet.id && o.colony === c.id,
        );
        return action(
          `${view.players[c.controller]?.name ?? 'Enemy'} at ${end!.name}`,
          orders(
            active
              ? without(list, 'attack', fleet.id)
              : [
                  ...without(list, 'attack', fleet.id),
                  { type: 'attack', fleet: fleet.id, colony: c.id },
                ],
          ),
          { active },
        );
      }),
      !armed ? 'no warships' : enemies.length === 0 && 'no enemy colony at the end of the move',
    ),
    group('Stance', stanceItems(fleet, list)),
  ];
};

const UNIT_NAME: Readonly<Record<BuildItem, string>> = {
  transport: 'Transport',
  freight: 'Industry Transport',
  scout: 'Scout',
  frigate: 'Frigate',
  cruiser: 'Cruiser',
  dreadnought: 'Dreadnought',
  industry: 'Industry +1',
  defense: 'Defense Battery',
  heavy: 'Heavy Battery',
  fortress: 'Fortress',
  shield: 'Planetary Shield',
};

const CLOSED = 'builds open on Production turns';

export const systemWheel = (
  view: GameView,
  star: string,
  list: Order[],
  plan: Plan,
): WheelItem[] => {
  const details = action('Details', { do: 'details' });
  const colony = view.colonies.find((c) => c.star === star && c.controller === view.player);
  if (!colony) return [details];
  const production = isProductionTurn(view.turn, view.lastTurn);
  const b = colonyBudget(view, list, plan, colony);
  const build = (k: BuildItem) => {
    const n = b.items[k] ?? 0;
    return action(
      `${UNIT_NAME[k]}${n > 0 ? ` ×${n}` : ''} · ${PRICES[k]}`,
      orders(b.setBuild({ ...b.items, [k]: n + 1 })),
      { active: n > 0, disabled: !production ? CLOSED : (b.blocked(k) ?? false) },
    );
  };
  const share = (label: string, amount: number) => {
    const n = Math.max(0, Math.min(b.researchMax, amount));
    return action(label, orders(b.setResearch(n)), {
      active: n === b.researching,
      disabled: n === b.researching && n !== amount && 'nothing more to put in',
    });
  };
  return [
    group('Ships', SHIP_ITEMS.filter(b.offered).map(build), !production && CLOSED),
    group('Defenses', DEFENCE_ITEMS.filter(b.offered).map(build), !production && CLOSED),
    build('industry'),
    group(
      'Research',
      [
        share('None', 0),
        share('+1', b.researching + 1),
        share('+5', b.researching + 5),
        share(`All ${b.researchMax}`, b.researchMax),
      ],
      !production ? CLOSED : plan.length === 0 && 'research plan is empty',
    ),
    details,
  ];
};
