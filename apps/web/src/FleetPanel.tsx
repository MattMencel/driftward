import {
  canTakeOrders,
  carrying,
  type Fleet,
  type GameView,
  type Hex,
  has,
  isWarship,
  nebulaSet,
  type Order,
  type ShipType,
  type Stance,
  speedOf,
  starAt,
  stepsThisTurn,
} from '@driftward/rules';
import { useState } from 'react';
import { PlayerMark, Segmented, Stepper } from './controls';
import { IndustryUnload, MergeControls, unloadOf, withoutUnload } from './FleetCargo';
import { Chit } from './icons/Icon';
import { fleetOrder, pickShips, SHIP_TYPES, without, withoutSplit } from './orderList';

export type Sending = Partial<Record<ShipType, number>>;

const sameHex = (a: Hex, b: Hex) => a.q === b.q && a.r === b.r;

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

export const composition = (fleet: Fleet) =>
  SHIP_TYPES.map((t) => [t, fleet.ships.filter((s) => s.type === t).length] as const).filter(
    ([, n]) => n > 0,
  );

const TARGETS: readonly (readonly [Stance['target'], string])[] = [
  ['warships', 'Warships'],
  ['unarmed', 'Unarmed'],
];

const RETREATS: readonly (readonly [Stance['retreat'], string])[] = [
  ['never', 'Never'],
  ['losing', 'Losing'],
  ['immediately', 'At once'],
];

export const FleetPanel = ({
  view,
  fleet,
  own,
  orders,
  setOrders,
  route,
  onSelect,
}: {
  view: GameView;
  fleet: Fleet;
  own: readonly Fleet[];
  orders: Order[];
  setOrders: (orders: Order[]) => void;
  route: readonly Hex[];
  onSelect: (fleet: string) => void;
}) => {
  const [picking, setPicking] = useState<Sending | null>(null);
  const canOrder = canTakeOrders(view, fleet);
  const ships = composition(fleet);
  const total = fleet.ships.length;
  const taking = picking ? pickShips(fleet, picking) : [];
  const born = orders.find((o) => o.type === 'split' && o.as === fleet.id);
  const split = () => {
    let n = 1;
    while (own.some((f) => f.id === `${fleet.id}+${n}`)) n++;
    const as = `${fleet.id}+${n}`;
    setOrders([...orders, { type: 'split', fleet: fleet.id, ships: taking, as }]);
    setPicking(null);
    onSelect(as);
  };
  const steps = stepsThisTurn(route, speedOf(view, fleet.ships), nebulaSet(view.map));
  const endStar = starAt(view.map, steps > 0 ? route[steps - 1]! : fleet.hex);
  const destination = route.length > 0 ? starAt(view.map, route[route.length - 1]!) : undefined;
  const loaded = carrying(fleet.ships, 'population').length;
  const unload = unloadOf(orders, fleet.id, 'population');
  const pendingStance = fleetOrder(orders, 'stance', fleet.id);
  const stance: Stance = {
    target: pendingStance?.target ?? fleet.stance.target,
    retreat: pendingStance?.retreat ?? fleet.stance.retreat,
  };
  const setStance = (change: Partial<Stance>) => {
    const next = { ...stance, ...change };
    const rest = without(orders, 'stance', fleet.id);
    const same = next.target === fleet.stance.target && next.retreat === fleet.stance.retreat;
    setOrders(same ? rest : [...rest, { type: 'stance', fleet: fleet.id, ...next }]);
  };
  const holding = !!fleetOrder(orders, 'hold', fleet.id);
  const armed = fleet.ships.some((s) => isWarship(s.type));
  const enemyColonies = endStar
    ? view.colonies.filter((c) => c.star === endStar.id && c.controller !== view.player)
    : [];
  const here =
    starAt(view.map, fleet.hex)?.name ??
    (sameHex(fleet.hex, view.players[view.player]!.entry) ? 'entry' : 'deep space');

  return (
    <section className="fleet">
      <div className="row">
        <h4>
          <PlayerMark player={view.player} /> Fleet {fleet.id}{' '}
          <small>{born?.type === 'split' ? `new from ${born.fleet}` : `at ${here}`}</small>
        </h4>
        {born?.type === 'split' ? (
          <button
            type="button"
            onClick={() => {
              setOrders(withoutSplit(orders, fleet.id));
              onSelect(born.fleet);
            }}
          >
            Undo split
          </button>
        ) : (
          canOrder &&
          total > 1 && (
            <button
              type="button"
              className={picking ? 'on' : ''}
              aria-pressed={!!picking}
              onClick={() => setPicking(picking ? null : {})}
            >
              Split off
            </button>
          )
        )}
      </div>
      <div className="chits">
        {ships.map(([t, n]) => (
          <span key={t} className="chit-step">
            <Chit name={t} count={n} owner={view.player} />
            {picking && (
              <Stepper
                label={`${t} to split off`}
                value={picking[t] ?? 0}
                max={n}
                of={n}
                onChange={(v) => setPicking({ ...picking, [t]: v })}
              />
            )}
          </span>
        ))}
      </div>
      {picking && (
        <div className="row">
          <span className="note">
            {taking.length === 0
              ? 'Pick the ships for the new fleet.'
              : `New fleet of ${taking.length}; ${total - taking.length} stay in ${fleet.id}.`}
          </span>
          <span className="seg">
            <button
              type="button"
              disabled={taking.length === 0 || taking.length === total}
              onClick={split}
            >
              Split
            </button>
            <button type="button" onClick={() => setPicking(null)}>
              Cancel
            </button>
          </span>
        </div>
      )}
      <p className="note">
        {!canOrder
          ? "In deep space: it can't take orders until it reaches a star."
          : picking
            ? ''
            : 'Click a star to send the fleet.'}
        {destination && (
          <>
            {' '}
            Heading to <strong>{destination.name}</strong>, {turnsToGo(view, fleet, route)} turn(s).
          </>
        )}
      </p>
      <div className="row">
        <span className="label">Target</span>
        <Segmented
          label="Target"
          value={stance.target}
          options={TARGETS}
          onChange={(target) => setStance({ target })}
        />
      </div>
      <div className="row">
        <span className="label">Retreat</span>
        <Segmented
          label="Retreat"
          value={stance.retreat}
          options={RETREATS}
          onChange={(retreat) => setStance({ retreat })}
        />
      </div>
      {canOrder && (
        <div className="seg actions">
          {fleet.route.length > 0 && !fleetOrder(orders, 'move', fleet.id) && (
            <button
              type="button"
              className={holding ? 'on' : ''}
              aria-pressed={holding}
              onClick={() =>
                setOrders(
                  holding
                    ? without(orders, 'hold', fleet.id)
                    : [...orders, { type: 'hold', fleet: fleet.id }],
                )
              }
            >
              Hold here
            </button>
          )}
          <MergeControls fleet={fleet} own={own} orders={orders} setOrders={setOrders} />
          {armed &&
            endStar &&
            enemyColonies.map((c) => {
              const active = orders.some(
                (o) => o.type === 'attack' && o.fleet === fleet.id && o.colony === c.id,
              );
              return (
                <button
                  type="button"
                  key={c.id}
                  className={active ? 'on' : ''}
                  aria-pressed={active}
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
                  Attack {view.players[c.controller]!.name} at {endStar.name}
                </button>
              );
            })}
        </div>
      )}
      {loaded > 0 && endStar && view.systems[endStar.id] && (
        <div className="unload">
          <span className="label">
            Unload at {endStar.name} · {loaded} aboard
          </span>
          {view.systems[endStar.id]!.map((p, i) => {
            const holder = view.colonies.find((c) => c.star === endStar.id && c.planet === i);
            const active =
              unload && unload.target.star === endStar.id && unload.target.planet === i;
            return (
              <div key={i} className="row">
                <span>
                  {p.habitability} · cap {p.cap}
                  {p.rich ? ' · rich' : ''}
                  {holder ? (holder.owner === view.player ? ' · yours' : ' · enemy') : ''}
                </span>
                {p.habitability === 'barren' && !has(view.research, 'pressureDomes') ? (
                  <span className="muted">needs Pressure Domes</span>
                ) : (
                  <Stepper
                    label={`colonists for planet ${i + 1}`}
                    value={active ? unload.count : 0}
                    max={loaded}
                    onChange={(count) => {
                      const rest = withoutUnload(orders, fleet.id, 'population');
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
      {endStar && (
        <IndustryUnload
          view={view}
          fleet={fleet}
          star={endStar}
          orders={orders}
          setOrders={setOrders}
        />
      )}
    </section>
  );
};
