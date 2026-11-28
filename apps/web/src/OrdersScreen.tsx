import {
  canTakeOrders,
  carrying,
  type Fleet,
  type GameView,
  type Hex,
  inSupply,
  isProductionTurn,
  type MoveOrder,
  type Order,
  ownFleets,
  rectangle,
  routeFor,
  starAt,
  validateOrders,
  viewFor,
} from '@driftward/rules';
import { useMemo, useState } from 'react';
import { Board } from './board/Board';
import { PLAYER_CSS } from './board/palette';
import { ColoniesPanel } from './ColoniesPanel';
import { PlayerMark } from './controls';
import { describe } from './describe';
import { composition, FleetPanel, type Sending } from './FleetPanel';
import { Chits } from './icons/Icon';
import { OrdersFooter } from './OrdersFooter';
import { fleetOrder, pickShips, without, withShips } from './orderList';
import { ResearchPanel } from './ResearchPanel';
import { SystemCard } from './SystemCard';
import type { Session } from './session';

type Tab = 'fleets' | 'colonies' | 'research' | 'log';

const sameHex = (a: Hex, b: Hex) => a.q === b.q && a.r === b.r;

const plannedRoute = (view: GameView, fleet: Fleet, orders: Order[]): readonly Hex[] => {
  const move = fleetOrder(orders, 'move', fleet.id);
  if (move) return routeFor(view, fleet, move) ?? [];
  if (fleetOrder(orders, 'hold', fleet.id)) return [];
  return fleet.route;
};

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
  const [selectedStar, setSelectedStar] = useState<string | null>(null);
  const [sending, setSending] = useState<Sending>({});
  const [splitting, setSplitting] = useState(false);
  const [tab, setTab] = useState<Tab>('fleets');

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

  const select = (f: Fleet | null) => {
    setSelected(f?.id ?? null);
    setSending({});
    setSplitting(false);
  };

  const shipsToSend = (f: Fleet) => (splitting ? pickShips(f, sending) : undefined);

  const changeSending = (next: Sending) => {
    setSending(next);
    const move = fleet && fleetOrder(orders, 'move', fleet.id);
    if (!fleet || !move) return;
    setOrders([...without(orders, 'move', fleet.id), withShips(move, pickShips(fleet, next))]);
  };

  const onHex = (hex: Hex) => {
    const star = starAt(view.map, hex);
    setSelectedStar(star?.id ?? null);
    if (fleet && canTakeOrders(view, fleet) && star && !sameHex(star.hex, fleet.hex)) {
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

  const production = isProductionTurn(view.turn, view.lastTurn);
  const log = session.logs[view.player] ?? [];

  const ownColonies = view.colonies.filter((c) => c.controller === view.player).length;
  const tabs: readonly (readonly [Tab, string])[] = [
    ['fleets', `Fleets ${own.length}`],
    ['colonies', `Colonies ${ownColonies}${production ? ' •' : ''}`],
    ['research', 'Research'],
    ['log', `Log ${log.length}`],
  ];

  return (
    <div className="game">
      <Board view={view} selectedFleet={selected} route={route} supply={supply} onHex={onHex} />
      <aside className="panel">
        <header>
          <strong style={{ color: PLAYER_CSS[view.player] }}>
            <PlayerMark player={view.player} /> {view.players[view.player]!.name}
          </strong>
          <span className="muted">
            Turn {view.turn}/{view.lastTurn}
            {production ? ' · Production' : ''}
          </span>
        </header>

        <div className="panel-scroll">
          {selectedStar && (
            <SystemCard view={view} star={selectedStar} onClose={() => setSelectedStar(null)} />
          )}

          {fleet && (
            <FleetPanel
              view={view}
              fleet={fleet}
              own={own}
              orders={orders}
              setOrders={setOrders}
              route={route}
              splitting={splitting}
              setSplitting={(on) => {
                setSplitting(on);
                changeSending({});
              }}
              sending={sending}
              setSending={changeSending}
            />
          )}

          <div className="tabs" role="tablist" aria-label="Panel">
            {tabs.map(([id, text]) => (
              <button
                type="button"
                role="tab"
                key={id}
                aria-selected={tab === id}
                className={tab === id ? 'on' : ''}
                onClick={() => setTab(id)}
              >
                {text}
              </button>
            ))}
          </div>

          {tab === 'fleets' && (
            <section>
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
                          (sameHex(f.hex, view.players[view.player]!.entry)
                            ? 'entry'
                            : 'deep space')}
                      </span>
                      <span>
                        <Chits items={composition(f)} owner={view.player} />
                        {carrying(f.ships, 'industry').length > 0
                          ? ` (${carrying(f.ships, 'industry').length} with Industry)`
                          : ''}
                      </span>
                    </button>
                  </li>
                ))}
              </ul>
            </section>
          )}
          {tab === 'colonies' && (
            <ColoniesPanel view={view} orders={orders} setOrders={setOrders} />
          )}
          {tab === 'research' && <ResearchPanel view={view} orders={orders} />}
          {tab === 'log' && (
            <section>
              {log.length === 0 && <p className="muted">Nothing to report.</p>}
              <ul className="log">
                {log.map((e, i) => (
                  <li key={i}>{describe(view, e)}</li>
                ))}
              </ul>
            </section>
          )}
        </div>

        <OrdersFooter
          view={view}
          orders={orders}
          errors={errors}
          setOrders={setOrders}
          onQuit={onQuit}
          onSubmit={() => onSubmit(orders)}
        />
      </aside>
    </div>
  );
};
