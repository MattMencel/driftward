import {
  canTakeOrders,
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
import { useBoardOrders } from './boardOrders';
import { describe } from './describe';
import { byStatus, enemyNear, fleetStatus, needsOrders } from './fleetStatus';
import { type Drawer, Hud } from './Hud';
import { plannedRoute, pruneUnloads, without } from './orderList';
import { PlanetsList } from './PlanetsList';
import { budgets, nextProductionTurn, unspent } from './production';
import { ResearchPanel } from './ResearchPanel';
import { applyPlan, livePlan, type Plan, researchSpend } from './researchPlan';
import type { Session } from './session';

const sameHex = (a: Hex, b: Hex) => a.q === b.q && a.r === b.r;

const DRAWER_NAME: Record<Drawer, string> = {
  research: 'Research',
  log: 'Log',
  planets: 'Known planets',
};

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
  const production = isProductionTurn(view.turn, view.lastTurn);
  const [mode, setMode] = useState<View>(() => openingView(production));
  const [drawer, setDrawer] = useState<Drawer | null>(null);
  const [fitSeq, setFitSeq] = useState(0);
  const plan = livePlan(view.research, savedPlan);
  const mine = view.colonies.filter((c) => c.controller === view.player);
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

  const own = splitFleets(ownFleets(view), orders);
  const [woken] = useState(
    () => new Set(own.filter((f) => asleep.includes(f.id) && enemyNear(view, f)).map((f) => f.id)),
  );
  const sleeping = asleep.filter((id) => own.some((f) => f.id === id) && !woken.has(id));
  const sleep = { asleep: new Set(sleeping), woken };
  const status = (f: Fleet) => fleetStatus(view, f, orders, sleep);
  const idle = byStatus(own, status).filter((f) => needsOrders(status(f)));
  useEffect(() => {
    if (sleeping.length !== asleep.length) onSleep(sleeping);
  });
  const toggleSleep = (id: string) =>
    onSleep(sleeping.includes(id) ? sleeping.filter((s) => s !== id) : [...sleeping, id]);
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
  const allBudgets = production ? budgets(view, orders) : [];
  const withOutput = allBudgets.filter((b) => b.output > b.spent).length;
  const log = session.logs[view.player] ?? [];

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
    systemStar: selectedStar,
    onSystem: setSelectedStar,
    onCloseSystem: () => setSelectedStar(null),
    onResearch: () => setDrawer('research'),
  });

  const onHex = (hex: Hex, shift: boolean) => {
    const star = starAt(view.map, hex);
    if (mode === 'system') return setSelectedStar(star?.id ?? null);
    if (interact.targeting) return interact.target(hex, shift);
    if (fleet && canTakeOrders(view, fleet) && star && !sameHex(star.hex, fleet.hex)) {
      const move: MoveOrder = { type: 'move', fleet: fleet.id, destination: star.id };
      setOrders([...without(without(orders, 'move', fleet.id), 'hold', fleet.id), move]);
      return;
    }
    const here = own.filter((f) => sameHex(f.hex, hex));
    if (here.length === 0) return setSelected(null);
    const index = here.findIndex((f) => f.id === selected);
    setSelected(here[(index + 1) % here.length]!.id);
  };

  const hint =
    mode === 'counters'
      ? idle.length > 0
        ? `${idle.length} need orders`
        : null
      : withOutput > 0
        ? `${withOutput} ${withOutput === 1 ? 'colony' : 'colonies'} with Output left`
        : null;

  return (
    <div className="game">
      <Hud
        view={view}
        mode={mode}
        onMode={setMode}
        hint={hint}
        onNext={interact.board.onNext}
        drawer={drawer}
        onDrawer={setDrawer}
        logCount={log.length}
        onFit={() => setFitSeq((n) => n + 1)}
        orders={orders}
        errors={errors}
        setOrders={setOrders}
        onQuit={onQuit}
        unspent={unspent(allBudgets)}
        nextProduction={nextProductionTurn(view.turn, view.lastTurn)}
        onSpend={() => setMode('system')}
        onSubmit={() => onSubmit(orders)}
      />
      <Board
        view={view}
        selectedFleet={onBoard(selected)}
        focusStar={mode === 'system' ? selectedStar : null}
        idle={idle.map((f) => onBoard(f.id)!)}
        route={interact.dragRoute ?? route}
        supply={supply}
        onHex={onHex}
        mode={mode}
        onMode={setMode}
        fitSeq={fitSeq}
        {...interact.board}
      >
        {interact.board.children}
        {drawer && (
          <aside className="board-drawer" aria-label={DRAWER_NAME[drawer]}>
            <button
              type="button"
              className="board-drawer-close"
              aria-label={`Close ${DRAWER_NAME[drawer]}`}
              onClick={() => setDrawer(null)}
            >
              ×
            </button>
            {drawer === 'research' && (
              <ResearchPanel view={view} orders={orders} plan={plan} onPlan={changePlan} />
            )}
            {drawer === 'log' && <LogList view={view} log={log} />}
            {drawer === 'planets' && (
              <PlanetsList
                view={view}
                onStar={(star) => {
                  setMode('system');
                  setSelectedStar(star);
                }}
              />
            )}
          </aside>
        )}
      </Board>
    </div>
  );
};
