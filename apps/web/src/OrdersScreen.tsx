import {
  type BuildItem,
  canTakeOrders,
  DEFAULT_STANCE,
  type Fleet,
  type GameView,
  type Hex,
  has,
  inSupply,
  isProductionTurn,
  isWarship,
  type MoveOrder,
  nebulaSet,
  type Order,
  ownFleets,
  PRICES,
  populationCap,
  projectColony,
  rectangle,
  researchAfter,
  routeFor,
  type ShipType,
  type Stance,
  speedOf,
  starAt,
  starById,
  stepsThisTurn,
  UNIT_TECH,
  validateOrders,
  viewFor,
} from '@driftward/rules';
import { useMemo, useState } from 'react';
import { Board } from './Board';
import { describe, orderText } from './describe';
import { PLAYER_CSS } from './hexmath';
import { ResearchPanel, ResearchPayments } from './ResearchPanel';
import type { Session } from './session';

const SHIP_TYPES: ShipType[] = ['scout', 'frigate', 'cruiser', 'dreadnought', 'transport'];
const BUILD_ITEMS: BuildItem[] = [
  'transport',
  'scout',
  'frigate',
  'cruiser',
  'dreadnought',
  'industry',
  'defense',
  'heavy',
  'fortress',
  'shield',
];

const sameHex = (a: Hex, b: Hex) => a.q === b.q && a.r === b.r;

const fleetOrder = <T extends Order['type']>(orders: Order[], type: T, fleet: string) =>
  orders.find((o) => o.type === type && 'fleet' in o && o.fleet === fleet) as
    | Extract<Order, { type: T }>
    | undefined;

const without = (orders: Order[], type: Order['type'], key: string) =>
  orders.filter(
    (o) =>
      !(
        o.type === type &&
        (('fleet' in o && o.fleet === key) || ('colony' in o && o.colony === key))
      ),
  );

const plannedRoute = (view: GameView, fleet: Fleet, orders: Order[]): readonly Hex[] => {
  const move = fleetOrder(orders, 'move', fleet.id);
  if (move) return routeFor(view, fleet, move) ?? [];
  if (fleetOrder(orders, 'hold', fleet.id)) return [];
  return fleet.route;
};

const turnsToGo = (view: GameView, fleet: Fleet, route: readonly Hex[]): number => {
  const nebula = nebulaSet(view.map);
  let rest = route;
  let turns = 0;
  while (rest.length > 0 && turns < 100) {
    rest = rest.slice(Math.max(1, stepsThisTurn(rest, speedOf(view, fleet.ships), nebula)));
    turns++;
  }
  return turns;
};

const composition = (fleet: Fleet) =>
  SHIP_TYPES.map((t) => [t, fleet.ships.filter((s) => s.type === t).length] as const).filter(
    ([, n]) => n > 0,
  );

export const OrdersScreen = ({
  session,
  onSubmit,
  onQuit,
}: {
  session: Session;
  onSubmit: (orders: Order[]) => void;
  onQuit: () => void;
}) => {
  const view = useMemo(() => viewFor(session.state, session.current), [session]);
  const [orders, setOrders] = useState<Order[]>([]);
  const [selected, setSelected] = useState<string | null>(null);
  const [sending, setSending] = useState<Partial<Record<ShipType, number>>>({});

  const own = ownFleets(view);
  const fleet = own.find((f) => f.id === selected) ?? null;
  const route = useMemo(
    () => (fleet ? plannedRoute(view, fleet, orders) : []),
    [view, fleet, orders],
  );
  const supply = useMemo(
    () =>
      fleet?.ships.some((s) => s.type !== 'scout')
        ? rectangle(view.map.cols, view.map.rows).filter((h) => inSupply(view, h))
        : [],
    [view, fleet],
  );
  const errors = validateOrders(view, orders);
  const canOrder = (f: Fleet) => canTakeOrders(view, f);
  const unlocked = researchAfter(view, orders);

  const select = (f: Fleet | null) => {
    setSelected(f?.id ?? null);
    setSending({});
  };

  const shipsToSend = (f: Fleet): string[] | undefined => {
    const picked = SHIP_TYPES.flatMap((t) =>
      f.ships
        .filter((s) => s.type === t)
        .slice(0, sending[t] ?? Infinity)
        .map((s) => s.id),
    );
    return picked.length === f.ships.length ? undefined : picked;
  };

  const onHex = (hex: Hex) => {
    const star = starAt(view.map, hex);
    if (fleet && canOrder(fleet) && star && !sameHex(star.hex, fleet.hex)) {
      const ships = shipsToSend(fleet);
      const move: MoveOrder = {
        type: 'move',
        fleet: fleet.id,
        destination: star.id,
        ...(ships ? { ships } : {}),
      };
      setOrders([...without(without(orders, 'move', fleet.id), 'hold', fleet.id), move]);
      return;
    }
    const here = own.filter((f) => sameHex(f.hex, hex));
    if (here.length === 0) return select(null);
    const index = here.findIndex((f) => f.id === selected);
    select(here[(index + 1) % here.length]!);
  };

  const endHex = fleet
    ? (() => {
        const steps = stepsThisTurn(route, speedOf(view, fleet.ships), nebulaSet(view.map));
        return steps > 0 ? route[steps - 1]! : fleet.hex;
      })()
    : null;
  const endStar = endHex ? starAt(view.map, endHex) : undefined;
  const loaded = fleet ? fleet.ships.filter((s) => s.type === 'transport' && s.loaded).length : 0;
  const unload = fleet ? fleetOrder(orders, 'unload', fleet.id) : undefined;
  const production = isProductionTurn(view.turn, view.lastTurn);
  const pendingStance = fleet ? fleetOrder(orders, 'stance', fleet.id) : undefined;
  const stance: Stance = fleet
    ? {
        target: pendingStance?.target ?? fleet.stance.target,
        retreat: pendingStance?.retreat ?? fleet.stance.retreat,
      }
    : DEFAULT_STANCE;
  const setStance = (change: Partial<Stance>) => {
    if (!fleet) return;
    const next = { ...stance, ...change };
    const rest = without(orders, 'stance', fleet.id);
    const same = next.target === fleet.stance.target && next.retreat === fleet.stance.retreat;
    setOrders(same ? rest : [...rest, { type: 'stance', fleet: fleet.id, ...next }]);
  };
  const armed = fleet ? fleet.ships.some((s) => isWarship(s.type)) : false;
  const enemyColonies = endStar
    ? view.colonies.filter((c) => c.star === endStar.id && c.controller !== view.player)
    : [];
  const log = session.logs[view.player] ?? [];

  return (
    <div className="game">
      <Board view={view} selectedFleet={selected} route={route} supply={supply} onHex={onHex} />
      <aside className="panel">
        <header>
          <strong style={{ color: PLAYER_CSS[view.player] }}>
            {view.players[view.player]!.name}
          </strong>
          <span className="muted">
            Turn {view.turn}/{view.lastTurn}
            {production ? ' · Production' : ''}
          </span>
        </header>

        {log.length > 0 && (
          <section>
            <h3>Last turn</h3>
            <ul className="log">
              {log.map((e, i) => (
                <li key={i}>{describe(view, e)}</li>
              ))}
            </ul>
          </section>
        )}

        <section>
          <h3>Fleets</h3>
          <ul className="fleets">
            {own.map((f) => (
              <li key={f.id}>
                <button
                  type="button"
                  className={f.id === selected ? 'active' : ''}
                  onClick={() => select(f)}
                >
                  <span>{f.id}</span>
                  <span className="muted">
                    {starAt(view.map, f.hex)?.name ??
                      (sameHex(f.hex, view.players[view.player]!.entry) ? 'entry' : 'deep space')}
                  </span>
                  <span>
                    {composition(f)
                      .map(([t, n]) => `${n} ${t}`)
                      .join(', ')}
                  </span>
                </button>
              </li>
            ))}
          </ul>
        </section>

        {fleet && (
          <section>
            <h3>Fleet {fleet.id}</h3>
            {canOrder(fleet) ? (
              <>
                <p className="muted">Click a star to send this fleet there.</p>
                <div className="split">
                  {composition(fleet).map(([t, n]) => (
                    <label key={t}>
                      {t}
                      <input
                        type="number"
                        min={0}
                        max={n}
                        value={Math.min(sending[t] ?? n, n)}
                        onChange={(e) => setSending({ ...sending, [t]: Number(e.target.value) })}
                      />
                      <span className="muted">/ {n}</span>
                    </label>
                  ))}
                </div>
              </>
            ) : (
              <p className="muted">In deep space: it can't take orders until it reaches a star.</p>
            )}
            {route.length > 0 && (
              <p>
                Heading to{' '}
                {view.map.stars.find((s) => sameHex(s.hex, route[route.length - 1]!))?.name},{' '}
                {turnsToGo(view, fleet, route)} turn(s) away.
              </p>
            )}
            {canOrder(fleet) && fleet.route.length > 0 && !fleetOrder(orders, 'move', fleet.id) && (
              <button
                type="button"
                onClick={() =>
                  setOrders(
                    fleetOrder(orders, 'hold', fleet.id)
                      ? without(orders, 'hold', fleet.id)
                      : [...orders, { type: 'hold', fleet: fleet.id }],
                  )
                }
              >
                {fleetOrder(orders, 'hold', fleet.id) ? 'Cancel hold' : 'Hold here'}
              </button>
            )}
            <div className="split">
              <label>
                Target
                <select
                  value={stance.target}
                  onChange={(e) => setStance({ target: e.target.value as Stance['target'] })}
                >
                  <option value="warships">Warships first</option>
                  <option value="unarmed">Unarmed first</option>
                </select>
              </label>
              <label>
                Retreat
                <select
                  value={stance.retreat}
                  onChange={(e) => setStance({ retreat: e.target.value as Stance['retreat'] })}
                >
                  <option value="never">Never</option>
                  <option value="losing">When losing</option>
                  <option value="immediately">Immediately</option>
                </select>
              </label>
            </div>
            {armed && endStar && enemyColonies.length > 0 && (
              <div className="attack">
                {enemyColonies.map((c) => {
                  const active = orders.some(
                    (o) => o.type === 'attack' && o.fleet === fleet.id && o.colony === c.id,
                  );
                  return (
                    <button
                      type="button"
                      key={c.id}
                      className={active ? 'primary' : ''}
                      onClick={() =>
                        setOrders(
                          active
                            ? without(orders, 'attack', fleet.id)
                            : [
                                ...without(orders, 'attack', fleet.id),
                                { type: 'attack', fleet: fleet.id, colony: c.id },
                              ],
                        )
                      }
                    >
                      {active ? 'Cancel attack on ' : 'Attack '}
                      {view.players[c.controller]!.name}'s colony at {endStar.name}
                    </button>
                  );
                })}
              </div>
            )}
            {loaded > 0 && endStar && view.systems[endStar.id] && (
              <div className="unload">
                <p>
                  Unload at {endStar.name} ({loaded} loaded):
                </p>
                {view.systems[endStar.id]!.map((p, i) => {
                  const holder = view.colonies.find((c) => c.star === endStar.id && c.planet === i);
                  const active =
                    unload && unload.target.star === endStar.id && unload.target.planet === i;
                  return (
                    <div key={i} className="row">
                      <span>
                        {p.habitability} {p.cap}
                        {p.rich ? ' ★' : ''}
                        {holder ? (holder.owner === view.player ? ' (yours)' : ' (enemy)') : ''}
                      </span>
                      {p.habitability === 'barren' && !has(view.research, 'barrenSettlement') ? (
                        <span className="muted">needs Barren Settlement</span>
                      ) : (
                        <input
                          type="number"
                          min={0}
                          max={loaded}
                          value={active ? unload.count : 0}
                          onChange={(e) => {
                            const count = Number(e.target.value);
                            const rest = without(orders, 'unload', fleet.id);
                            setOrders(
                              count > 0
                                ? [
                                    ...rest,
                                    {
                                      type: 'unload',
                                      fleet: fleet.id,
                                      target: { star: endStar.id, planet: i },
                                      count,
                                    },
                                  ]
                                : rest,
                            );
                          }}
                        />
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </section>
        )}

        {view.colonies.some((c) => c.controller === view.player) && (
          <section>
            <h3>Colonies</h3>
            {view.colonies
              .filter((c) => c.controller === view.player)
              .map((c) => {
                const planet = view.systems[c.star]![c.planet]!;
                const projection = projectColony(
                  { ...c, population: c.population ?? 0, industry: c.industry ?? 0 },
                  planet,
                );
                const build = orders.find((o) => o.type === 'build' && o.colony === c.id);
                const items = build && build.type === 'build' ? build.items : {};
                const research = build && build.type === 'build' ? (build.research ?? {}) : {};
                const spent =
                  BUILD_ITEMS.reduce((sum, k) => sum + PRICES[k] * (items[k] ?? 0), 0) +
                  Object.values(research).reduce((sum, n) => sum + (n ?? 0), 0);
                const setBuild = (next: typeof items, paying: typeof research) =>
                  setOrders([
                    ...without(orders, 'build', c.id),
                    {
                      type: 'build',
                      colony: c.id,
                      items: next,
                      ...(Object.keys(paying).length > 0 ? { research: paying } : {}),
                    },
                  ]);
                const buildable = BUILD_ITEMS.filter((k) => {
                  const needs = UNIT_TECH[k];
                  if (needs && !has(unlocked, needs)) return false;
                  return k !== 'shield' || !c.shield;
                });
                return (
                  <div key={c.id} className="colony">
                    <div className="row">
                      <strong>{starById(view.map, c.star).name}</strong>
                      <span className="muted">
                        {planet.habitability} · pop {c.population}/
                        {populationCap(view.research, planet)} · industry {c.industry}
                        {c.batteries
                          ? ` · batteries ${c.batteries.defense}/${c.batteries.heavy}/${c.batteries.fortress}`
                          : ''}
                        {c.shield ? ' · shield' : ''}
                      </span>
                    </div>
                    {production && (
                      <>
                        <div className="muted">
                          Output {projection.output} · spent {spent} · left{' '}
                          {projection.output - spent}
                        </div>
                        <div className="split">
                          {buildable.map((k) => (
                            <label key={k}>
                              {k} ({PRICES[k]})
                              <input
                                type="number"
                                min={0}
                                value={items[k] ?? 0}
                                onChange={(e) =>
                                  setBuild({ ...items, [k]: Number(e.target.value) }, research)
                                }
                              />
                            </label>
                          ))}
                        </div>
                        <ResearchPayments
                          view={view}
                          orders={orders}
                          research={research}
                          left={projection.output - spent}
                          onChange={(paying) => setBuild(items, paying)}
                        />
                      </>
                    )}
                  </div>
                );
              })}
          </section>
        )}

        <ResearchPanel view={view} orders={orders} />

        <section>
          <h3>Orders</h3>
          {orders.length === 0 && <p className="muted">No orders yet.</p>}
          <ul className="orders">
            {orders.map((o, i) => (
              <li key={i}>
                <span>{orderText(view, o)}</span>
                <button type="button" onClick={() => setOrders(orders.filter((_, j) => j !== i))}>
                  ✕
                </button>
              </li>
            ))}
          </ul>
          {errors.length > 0 && (
            <ul className="errors">
              {errors.map((e, i) => (
                <li key={i}>{e}</li>
              ))}
            </ul>
          )}
        </section>

        <footer>
          <button type="button" onClick={onQuit}>
            Quit
          </button>
          <button
            type="button"
            className="primary"
            disabled={errors.length > 0}
            onClick={() => onSubmit(orders)}
          >
            End turn
          </button>
        </footer>
      </aside>
    </div>
  );
};
