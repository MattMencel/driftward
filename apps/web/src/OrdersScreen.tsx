import {
  canTakeOrders,
  carrying,
  type Fleet,
  type GameEvent,
  type GameView,
  type Hex,
  inSupply,
  isProductionTurn,
  type MoveOrder,
  type Order,
  ownFleets,
  rectangle,
  splitFleets,
  starAt,
  validateOrders,
  viewFor,
} from '@driftward/rules';
import { useEffect, useMemo, useState } from 'react';
import { Board } from './board/Board';
import { openingView, type View } from './board/counters';
import { PLAYER_CSS } from './board/palette';
import { useBoardOrders } from './boardOrders';
import { building } from './building';
import { ColoniesPanel } from './ColoniesPanel';
import { PlayerMark } from './controls';
import { describe } from './describe';
import { composition, FleetPanel } from './FleetPanel';
import { byStatus, enemyNear, fleetStatus, needsOrders } from './fleetStatus';
import { Chits } from './icons/Icon';
import { OrdersFooter } from './OrdersFooter';
import { plannedRoute, pruneUnloads, staying, without } from './orderList';
import { ProductionBanner, TurnTrack } from './ProductionBanner';
import { budgets, nextProductionTurn, unspent } from './production';
import { ResearchPanel } from './ResearchPanel';
import { applyPlan, livePlan, type Plan, researchSpend } from './researchPlan';
import { SystemCard } from './SystemCard';
import type { Session } from './session';

type Tab = 'fleets' | 'colonies' | 'research' | 'log';

const sameHex = (a: Hex, b: Hex) => a.q === b.q && a.r === b.r;

const LogList = ({ view, log }: { view: GameView; log: readonly GameEvent[] }) => (
  <section>
    {log.length === 0 && <p className="muted">Nothing to report.</p>}
    <ul className="log">
      {log.map((e, i) => (
        <li key={i}>{describe(view, e)}</li>
      ))}
    </ul>
  </section>
);

export const OrdersScreen = ({
  session,
  asleep,
  onSleep,
  plan: savedPlan,
  onPlan,
  onSubmit,
  onQuit,
}: {
  session: Session;
  asleep: readonly string[];
  onSleep: (fleets: readonly string[]) => void;
  plan: Plan;
  onPlan: (plan: Plan) => void;
  onSubmit: (orders: Order[]) => void;
  onQuit: () => void;
}) => {
  const view = useMemo(() => viewFor(session.state, session.current), [session]);
  const [orders, setRawOrders] = useState<Order[]>([]);
  const setOrders = (next: Order[]) =>
    setRawOrders(pruneUnloads(view, splitFleets(ownFleets(view), next), next));
  const [selected, setSelected] = useState<string | null>(null);
  const [selectedStar, setSelectedStar] = useState<string | null>(null);
  const [tab, setTab] = useState<Tab>('fleets');
  const [mode, setMode] = useState<View>(() =>
    openingView(isProductionTurn(view.turn, view.lastTurn)),
  );
  const plan = livePlan(view.research, savedPlan);
  const mine = view.colonies.filter((c) => c.controller === view.player);
  const [openColony, setOpenColony] = useState<string | null>(() => mine[0]?.id ?? null);
  const changePlan = (next: Plan) => {
    onPlan(next);
    setOrders(
      applyPlan(
        orders,
        view.research,
        next,
        mine.map((c) => [c.id, researchSpend(orders, c.id)] as const),
      ),
    );
  };
  const openColonyAt = (colony: string | null) => {
    setOpenColony(colony);
    setSelectedStar(null);
  };
  const [drawer, setDrawer] = useState<'research' | 'log' | null>(null);
  const systemStar = selectedStar ?? mine.find((c) => c.id === openColony)?.star ?? null;
  const onSystem = (star: string) => {
    setSelectedStar(star);
    const colony = mine.find((c) => c.star === star);
    if (colony) setOpenColony(colony.id);
  };
  const focusStar =
    selectedStar ??
    (tab === 'colonies' ? (mine.find((c) => c.id === openColony)?.star ?? null) : null);

  const own = splitFleets(ownFleets(view), orders);
  const [woken] = useState(
    () => new Set(own.filter((f) => asleep.includes(f.id) && enemyNear(view, f)).map((f) => f.id)),
  );
  const sleeping = asleep.filter((id) => own.some((f) => f.id === id) && !woken.has(id));
  const sleep = { asleep: new Set(sleeping), woken };
  const status = (f: Fleet) => fleetStatus(view, f, orders, sleep);
  const listed = byStatus(own, status);
  const idle = listed.filter((f) => needsOrders(status(f)));
  useEffect(() => {
    if (sleeping.length !== asleep.length) onSleep(sleeping);
  });
  const toggleSleep = (id: string) =>
    onSleep(sleeping.includes(id) ? sleeping.filter((s) => s !== id) : [...sleeping, id]);
  const nextIdle = () => {
    const at = idle.findIndex((f) => f.id === selected);
    const next = idle[(at + 1) % idle.length];
    if (next) select(next);
  };
  const newFrom = (id: string) => orders.find((o) => o.type === 'split' && o.as === id);
  const onBoard = (id: string | null): string | null => {
    const split = id ? newFrom(id) : undefined;
    return split?.type === 'split' ? onBoard(split.fleet) : id;
  };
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

  const select = (f: Fleet | null) => setSelected(f?.id ?? null);

  const interact = useBoardOrders({
    view,
    own,
    orders,
    setOrders,
    selected,
    select: setSelected,
    idle,
    asleep: sleeping,
    toggleSleep,
    status,
    mode,
    plan,
    systemStar,
    onSystem,
    onResearch: () => setDrawer('research'),
  });

  const onHex = (hex: Hex, shift: boolean) => {
    const star = starAt(view.map, hex);
    setSelectedStar(star?.id ?? null);
    const colony = star ? mine.find((c) => c.star === star.id) : undefined;
    if (mode === 'counters' && interact.targeting) {
      interact.target(hex, shift);
      return;
    }
    if (mode === 'system') {
      setSelectedStar(star?.id ?? null);
      if (colony) setOpenColony(colony.id);
      return;
    }
    if (fleet && canTakeOrders(view, fleet) && star && !sameHex(star.hex, fleet.hex)) {
      const move: MoveOrder = { type: 'move', fleet: fleet.id, destination: star.id };
      setOrders([...without(without(orders, 'move', fleet.id), 'hold', fleet.id), move]);
      return;
    }
    if (colony) setOpenColony(colony.id);
    const here = own.filter((f) => sameHex(f.hex, hex));
    if (here.length === 0) {
      if (colony) setTab('colonies');
      return select(null);
    }
    const index = here.findIndex((f) => f.id === selected);
    select(here[(index + 1) % here.length]!);
  };

  const production = isProductionTurn(view.turn, view.lastTurn);
  const allBudgets = production ? budgets(view, orders) : [];
  const queued = building(view, orders);
  const log = session.logs[view.player] ?? [];

  const ownColonies = mine.length;
  const tabs: readonly (readonly [Tab, string])[] = [
    ['fleets', `Fleets ${own.length}`],
    ['colonies', `Colonies ${ownColonies}${production ? ' •' : ''}`],
    ['research', 'Research'],
    ['log', `Log ${log.length}`],
  ];

  return (
    <div className="game">
      <Board
        view={view}
        selectedFleet={onBoard(selected)}
        focusStar={focusStar}
        idle={idle.map((f) => onBoard(f.id)!)}
        route={interact.dragRoute ?? route}
        supply={supply}
        onHex={onHex}
        mode={mode}
        onMode={setMode}
        {...interact.board}
        tools={
          <span className="seg">
            {(
              [
                ['research', 'Research'],
                ['log', `Log ${log.length}`],
              ] as const
            ).map(([id, text]) => (
              <button
                type="button"
                key={id}
                aria-pressed={drawer === id}
                className={drawer === id ? 'on' : ''}
                onClick={() => setDrawer(drawer === id ? null : id)}
              >
                {text}
              </button>
            ))}
          </span>
        }
      >
        {interact.board.children}
        {drawer && (
          <aside className="board-drawer" aria-label={drawer === 'research' ? 'Research' : 'Log'}>
            <button type="button" className="board-drawer-close" onClick={() => setDrawer(null)}>
              ×
            </button>
            {drawer === 'research' ? (
              <ResearchPanel view={view} orders={orders} plan={plan} onPlan={changePlan} />
            ) : (
              <LogList view={view} log={log} />
            )}
          </aside>
        )}
      </Board>
      <aside className="panel">
        <header>
          <strong style={{ color: PLAYER_CSS[view.player] }}>
            <PlayerMark player={view.player} /> {view.players[view.player]!.name}
          </strong>
          <span className="muted">
            Turn {view.turn}/{view.lastTurn}
          </span>
        </header>
        <TurnTrack view={view} />
        {production && allBudgets.some((b) => b.output > 0) && (
          <ProductionBanner all={allBudgets} onGo={() => setTab('colonies')} />
        )}

        <div className="panel-scroll">
          {selectedStar && (
            <SystemCard view={view} star={selectedStar} onClose={() => setSelectedStar(null)} />
          )}

          {fleet && (
            <FleetPanel
              key={fleet.id}
              view={view}
              fleet={fleet}
              own={own}
              orders={orders}
              setOrders={setOrders}
              route={route}
              onSelect={setSelected}
              asleep={sleeping.includes(fleet.id)}
              onSleep={() => toggleSleep(fleet.id)}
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
              {idle.length > 0 && (
                <div className="row fleets-head">
                  <span className="tag idle">{idle.length} need orders</span>
                  <button type="button" onClick={nextIdle}>
                    Next idle →
                  </button>
                </div>
              )}
              {queued.length > 0 && (
                <ul className="building">
                  {queued.map((b) => (
                    <li key={b.colony}>
                      <span className="label">Building</span>
                      <span>
                        {b.name} <span className="muted">· new fleet on turn {view.turn + 1}</span>
                      </span>
                      <Chits items={b.items} owner={view.player} />
                    </li>
                  ))}
                </ul>
              )}
              <ul className="fleets">
                {listed.map((f) => (
                  <li key={f.id}>
                    <button
                      type="button"
                      className={[f.id === selected ? 'active' : '', status(f).kind].join(' ')}
                      onClick={() => select(f)}
                    >
                      <span>{f.id}</span>
                      <span className="muted">
                        {starAt(view.map, f.hex)?.name ??
                          (sameHex(f.hex, view.players[view.player]!.entry)
                            ? 'entry'
                            : 'deep space')}
                        {newFrom(f.id) ? ' · new' : ''}
                      </span>
                      <span className={`tag ${status(f).kind}`}>{status(f).text}</span>
                      <span>
                        <Chits items={composition(staying(f, orders))} owner={view.player} />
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
            <ColoniesPanel
              view={view}
              orders={orders}
              setOrders={setOrders}
              plan={plan}
              open={openColony}
              onOpen={openColonyAt}
              onStar={setSelectedStar}
              onPlanTab={() => setTab('research')}
            />
          )}
          {tab === 'research' && (
            <ResearchPanel view={view} orders={orders} plan={plan} onPlan={changePlan} />
          )}
          {tab === 'log' && <LogList view={view} log={log} />}
        </div>

        <OrdersFooter
          view={view}
          orders={orders}
          errors={errors}
          setOrders={setOrders}
          onQuit={onQuit}
          unspent={unspent(allBudgets)}
          nextProduction={nextProductionTurn(view.turn, view.lastTurn)}
          onSpend={() => setTab('colonies')}
          onSubmit={() => onSubmit(orders)}
        />
      </aside>
    </div>
  );
};
