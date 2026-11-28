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
import { PlayerMark, Segmented, Stepper } from './controls';
import { IndustryUnload, MergeControls, unloadOf, withoutUnload } from './FleetCargo';
import { Chit } from './icons/Icon';
import { fleetOrder, SHIP_TYPES, without } from './orderList';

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
  splitting,
  setSplitting,
  sending,
  setSending,
}: {
  view: GameView;
  fleet: Fleet;
  own: readonly Fleet[];
  orders: Order[];
  setOrders: (orders: Order[]) => void;
  route: readonly Hex[];
  splitting: boolean;
  setSplitting: (on: boolean) => void;
  sending: Sending;
  setSending: (sending: Sending) => void;
}) => {
  const canOrder = canTakeOrders(view, fleet);
  const ships = composition(fleet);
  const total = fleet.ships.length;
  const sent = ships.reduce((sum, [t, n]) => sum + Math.min(sending[t] ?? n, n), 0);
  const partial = splitting && sent < total;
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
          <PlayerMark player={view.player} /> Fleet {fleet.id} <small>at {here}</small>
        </h4>
        {canOrder && total > 1 && (
          <button
            type="button"
            className={splitting ? 'on' : ''}
            aria-pressed={splitting}
            onClick={() => setSplitting(!splitting)}
          >
            Split off
          </button>
        )}
      </div>
      <div className="chits">
        {ships.map(([t, n]) => (
          <span key={t} className="chit-step">
            <Chit name={t} count={n} owner={view.player} />
            {splitting && (
              <Stepper
                label={`${t} to send`}
                value={Math.min(sending[t] ?? n, n)}
                max={n}
                of={n}
                onChange={(v) => setSending({ ...sending, [t]: v })}
              />
            )}
          </span>
        ))}
      </div>
      {splitting && (
        <div className="row">
          <span className="note">
            {partial ? `Sending ${sent} of ${total}; the rest stay here.` : `Sending all ${total}.`}
          </span>
          <span className="seg">
            <button type="button" onClick={() => setSending({})}>
              All
            </button>
            <button
              type="button"
              onClick={() => setSending(Object.fromEntries(ships.map(([t]) => [t, 0])))}
            >
              None
            </button>
          </span>
        </div>
      )}
      <p className="note">
        {canOrder
          ? `Click a star to send ${partial ? `these ${sent} ships` : 'the fleet'}.`
          : "In deep space: it can't take orders until it reaches a star."}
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
                {p.habitability === 'barren' && !has(view.research, 'barrenSettlement') ? (
                  <span className="muted">needs Barren Settlement</span>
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
