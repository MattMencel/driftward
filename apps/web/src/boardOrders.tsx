import {
  canTakeOrders,
  type Fleet,
  type GameView,
  type Hex,
  type MoveOrder,
  type Order,
  starAt,
  starById,
  validateOrders,
} from '@driftward/rules';
import { type ReactNode, useEffect, useRef, useState } from 'react';
import { ActionWheel } from './board/ActionWheel';
import type { View } from './board/counters';
import { ColonyBuild } from './ColonyBuild';
import { FleetTray } from './FleetTray';
import type { FleetStatus } from './fleetStatus';
import { fleetOrder, plannedRoute, without } from './orderList';
import { budgets } from './production';
import type { Plan } from './researchPlan';
import { SystemCard } from './SystemCard';
import { type Effect, fleetWheel, systemWheel } from './wheels';

const NOTICE_MS = 2600;

const sameHex = (a: Hex, b: Hex) => a.q === b.q && a.r === b.r;

const moveTo = (orders: Order[], fleet: string, move: MoveOrder) => [
  ...without(without(orders, 'move', fleet), 'hold', fleet),
  move,
];

export const useBoardOrders = ({
  view,
  own,
  orders,
  setOrders,
  selected,
  select,
  idle,
  asleep,
  toggleSleep,
  status,
  mode,
  plan,
  systemStar,
  onSystem,
  onCloseSystem,
  onResearch,
}: {
  view: GameView;
  own: readonly Fleet[];
  orders: Order[];
  setOrders: (orders: Order[]) => void;
  selected: string | null;
  select: (id: string | null) => void;
  idle: readonly Fleet[];
  asleep: readonly string[];
  toggleSleep: (id: string) => void;
  status: (f: Fleet) => FleetStatus;
  mode: View;
  plan: Plan;
  systemStar: string | null;
  onSystem: (star: string) => void;
  onCloseSystem: () => void;
  onResearch: () => void;
}) => {
  const [wheel, setWheel] = useState<{
    at: { x: number; y: number };
    fleet?: string;
    star?: string;
  } | null>(null);
  const [targeting, setTargeting] = useState<string | null>(null);
  const [splitting, setSplitting] = useState<string | null>(null);
  const [flash, setFlash] = useState<string | null>(null);
  const [dragRoute, setDragRoute] = useState<readonly Hex[] | null>(null);
  const [centre, setCentre] = useState<{ hex: Hex; seq: number } | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);

  const say = (text: string) => {
    clearTimeout(timer.current);
    setFlash(text);
    timer.current = setTimeout(() => setFlash(null), NOTICE_MS);
  };
  useEffect(() => () => clearTimeout(timer.current), []);
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !wheel) setTargeting(null);
    };
    window.addEventListener('keydown', key);
    return () => window.removeEventListener('keydown', key);
  }, [wheel]);

  const fleetById = (id: string | null) => own.find((f) => f.id === id);
  const topAt = (hex: Hex) => {
    const here = own.filter((f) => sameHex(f.hex, hex));
    return here.find((f) => f.id === selected) ?? here[0];
  };

  const tryMove = (fleet: Fleet, next: Order[]) => {
    if (!canTakeOrders(view, fleet)) return say("In deep space: it can't take orders yet.");
    const before = new Set(validateOrders(view, orders));
    const fresh = validateOrders(view, next).filter((e) => !before.has(e));
    if (fresh.length > 0) return say(fresh[0]!);
    setOrders(next);
  };

  const target = (hex: Hex, shift: boolean): boolean => {
    const fleet = fleetById(targeting);
    const star = starAt(view.map, hex);
    if (!fleet || !star) return false;
    if (sameHex(star.hex, fleet.hex)) {
      say('Pick a star other than the one it is at.');
      return true;
    }
    const old = fleetOrder(orders, 'move', fleet.id);
    const via = shift && old ? [...(old.via ?? []), old.destination] : [];
    tryMove(
      fleet,
      moveTo(orders, fleet.id, {
        type: 'move',
        fleet: fleet.id,
        destination: star.id,
        ...(via.length > 0 ? { via } : {}),
      }),
    );
    if (!shift) setTargeting(null);
    return true;
  };

  const pick = (effect: Effect) => {
    const id = wheel?.fleet ?? null;
    const star = wheel?.star ?? null;
    setWheel(null);
    if (effect.do === 'orders') setOrders(effect.orders);
    if (effect.do === 'details' && star) onSystem(star);
    if (!id) return;
    if (effect.do === 'target') setTargeting(id);
    if (effect.do === 'split') setSplitting(id);
    if (effect.do === 'sleep') toggleSleep(id);
  };

  const onContext = (hex: Hex, at: { x: number; y: number }) => {
    if (mode === 'system') {
      const star = starAt(view.map, hex);
      if (!star) return;
      onSystem(star.id);
      setWheel({ at, star: star.id });
      return;
    }
    const fleet = topAt(hex);
    if (!fleet) return;
    select(fleet.id);
    setWheel({ at, fleet: fleet.id });
  };

  const onDragCounter = (from: Hex, over: Hex | null) => {
    const fleet = topAt(from);
    if (!fleet) return;
    if (fleet.id !== selected) select(fleet.id);
    const star = over ? starAt(view.map, over) : undefined;
    if (!star || sameHex(star.hex, fleet.hex)) return setDragRoute([]);
    const move: MoveOrder = { type: 'move', fleet: fleet.id, destination: star.id };
    setDragRoute(plannedRoute(view, fleet, moveTo(orders, fleet.id, move)));
  };

  const onDropCounter = (from: Hex, to: Hex) => {
    setDragRoute(null);
    const fleet = topAt(from);
    const star = starAt(view.map, to);
    if (!fleet || !star || sameHex(star.hex, fleet.hex)) return;
    tryMove(
      fleet,
      moveTo(orders, fleet.id, { type: 'move', fleet: fleet.id, destination: star.id }),
    );
  };

  const onNext = () => {
    if (mode === 'system') {
      const open = budgets(view, orders).filter((b) => b.output > b.spent);
      if (open.length === 0) return;
      const ids = open.map((b) => view.colonies.find((c) => c.id === b.colony)!.star);
      const next = ids[(ids.indexOf(systemStar ?? '') + 1) % ids.length]!;
      onSystem(next);
      setCentre((c) => ({ hex: starById(view.map, next).hex, seq: (c?.seq ?? 0) + 1 }));
      return;
    }
    if (idle.length === 0) return;
    const at = idle.findIndex((f) => f.id === selected);
    const next = idle[(at + 1) % idle.length]!;
    select(next.id);
    setCentre((c) => ({ hex: next.hex, seq: (c?.seq ?? 0) + 1 }));
  };

  const wheelFleet = fleetById(wheel?.fleet ?? null);
  const trayFleet = fleetById(splitting) ?? fleetById(selected);
  const trayColony = view.colonies.find(
    (c) => c.star === systemStar && c.controller === view.player,
  );
  const overlay: ReactNode = (
    <>
      {wheel?.star && (
        <ActionWheel
          at={wheel.at}
          title={starById(view.map, wheel.star).name}
          items={systemWheel(view, wheel.star, orders, plan)}
          empty=""
          onPick={pick}
          onClose={() => setWheel(null)}
        />
      )}
      {wheel && wheelFleet && (
        <ActionWheel
          at={wheel.at}
          title={wheelFleet.id}
          items={fleetWheel(view, wheelFleet, own, orders, asleep.includes(wheelFleet.id))}
          empty="In deep space: no orders until it reaches a star."
          onPick={pick}
          onClose={() => setWheel(null)}
        />
      )}
      {mode === 'system' && systemStar && (
        <div className="board-tray board-tray-colony">
          <SystemCard view={view} star={systemStar} onClose={onCloseSystem} />
          {trayColony && (
            <ColonyBuild
              view={view}
              orders={orders}
              setOrders={setOrders}
              plan={plan}
              colony={trayColony}
              onPlanTab={onResearch}
            />
          )}
        </div>
      )}
      {mode === 'counters' && trayFleet && (
        <FleetTray
          view={view}
          fleets={own.filter((f) => sameHex(f.hex, trayFleet.hex))}
          own={own}
          selected={selected}
          status={status}
          orders={orders}
          setOrders={setOrders}
          splitting={splitting}
          onSelect={select}
          onSplitDone={(as) => {
            setSplitting(null);
            if (as) select(as);
          }}
        />
      )}
    </>
  );

  const aiming = fleetById(targeting);
  return {
    target,
    targeting: !!aiming,
    dragRoute,
    board: {
      onContext,
      onDragCounter,
      onDropCounter,
      onNext,
      centre,
      notice:
        flash ??
        (aiming
          ? `Pick a destination for ${aiming.id} · Shift-click adds a waypoint · Esc cancels`
          : null),
      children: overlay,
    },
  };
};
