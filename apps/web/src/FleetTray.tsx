import type { Fleet, GameView, Order, ShipType } from '@driftward/rules';
import { useState } from 'react';
import { ColonistUnload, IndustryUnload } from './FleetCargo';
import type { FleetStatus } from './fleetStatus';
import { Chit, Chits } from './icons/Icon';
import { composition, pickShips, staying, unloadingShips } from './orderList';
import { cargoStars, mergedInto, toggleMerge } from './wheels';

type Picked = Partial<Record<ShipType, number>>;

const DRAG_FLEET = 'application/x-driftward-fleet';
const DRAG_SHIP = 'application/x-driftward-ship';

export const FleetTray = ({
  view,
  fleets,
  own,
  selected,
  status,
  orders,
  setOrders,
  splitting,
  onSelect,
  onSplitDone,
}: {
  view: GameView;
  fleets: readonly Fleet[];
  own: readonly Fleet[];
  selected: string | null;
  status: (f: Fleet) => FleetStatus;
  orders: Order[];
  setOrders: (orders: Order[]) => void;
  splitting: string | null;
  onSelect: (id: string) => void;
  onSplitDone: (newFleet: string | null) => void;
}) => {
  const [picked, setPicked] = useState<Picked>({});
  const source = fleets.find((f) => f.id === splitting);

  if (source) {
    const kept = composition(staying(source, orders));
    const taking = pickShips(source, picked, unloadingShips(source, orders));
    const total = staying(source, orders).ships.length;
    const add = (t: ShipType, n: number) => {
      const have = kept.find(([k]) => k === t)?.[1] ?? 0;
      setPicked({ ...picked, [t]: Math.max(0, Math.min(have, (picked[t] ?? 0) + n)) });
    };
    const finish = () => {
      let n = 1;
      while (own.some((f) => f.id === `${source.id}+${n}`)) n++;
      const as = `${source.id}+${n}`;
      setOrders([...orders, { type: 'split', fleet: source.id, ships: taking, as }]);
      setPicked({});
      onSplitDone(as);
    };
    return (
      <div className="board-tray">
        <div className="board-tray-head">
          <strong>Split {source.id}</strong>
          <span className="muted">Drag chits into the new fleet, or click them.</span>
          <span className="seg">
            <button
              type="button"
              disabled={taking.length === 0 || taking.length === total}
              onClick={finish}
            >
              Split
            </button>
            <button
              type="button"
              onClick={() => {
                setPicked({});
                onSplitDone(null);
              }}
            >
              Cancel
            </button>
          </span>
        </div>
        <div className="board-tray-row">
          <div className="board-tray-fleet">
            <span>{source.id}</span>
            <span className="chits">
              {kept.map(([t, n]) => {
                const left = n - (picked[t] ?? 0);
                return left > 0 ? (
                  <button
                    type="button"
                    key={t}
                    className="chit-button"
                    draggable
                    onDragStart={(e) => e.dataTransfer.setData(DRAG_SHIP, t)}
                    onClick={() => add(t, 1)}
                  >
                    <Chit name={t} count={left} owner={view.player} />
                  </button>
                ) : null;
              })}
            </span>
          </div>
          <span className="muted">→</span>
          <fieldset
            className="board-tray-fleet board-tray-drop"
            aria-label="New fleet"
            onDragOver={(e) => e.preventDefault()}
            onDrop={(e) => {
              const t = e.dataTransfer.getData(DRAG_SHIP) as ShipType;
              if (t) add(t, 1);
            }}
          >
            <span>New fleet</span>
            <span className="chits">
              {Object.entries(picked).map(([t, n]) =>
                n ? (
                  <button
                    type="button"
                    key={t}
                    className="chit-button"
                    onClick={() => add(t as ShipType, -1)}
                  >
                    <Chit name={t as ShipType} count={n} owner={view.player} />
                  </button>
                ) : null,
              )}
            </span>
          </fieldset>
        </div>
      </div>
    );
  }

  const current = fleets.find((f) => f.id === selected);
  const cargo = current ? { view, fleet: current, orders, setOrders } : null;
  return (
    <div className="board-tray">
      <div className="board-tray-row">
        {fleets.map((f) => {
          const s = status(f);
          const joined = mergedInto(orders, f.id);
          return (
            <button
              type="button"
              key={f.id}
              className={['board-tray-fleet', f.id === selected ? 'active' : ''].join(' ').trim()}
              draggable
              onDragStart={(e) => e.dataTransfer.setData(DRAG_FLEET, f.id)}
              onDragOver={(e) => e.preventDefault()}
              onDrop={(e) => {
                const id = e.dataTransfer.getData(DRAG_FLEET);
                if (id && id !== f.id) setOrders(toggleMerge(orders, f.id, id));
              }}
              onClick={() => onSelect(f.id)}
              title="Drop another fleet here to merge it in"
            >
              <span>
                {f.id} <span className={`tag ${s.kind}`}>{s.text}</span>
                {joined.length > 0 && <span className="muted"> · merging {joined.join(', ')}</span>}
              </span>
              <Chits items={composition(staying(f, orders))} owner={view.player} />
            </button>
          );
        })}
      </div>
      {cargo && (
        <div className="board-tray-cargo">
          {cargoStars(view, cargo.fleet, orders).map((star) => (
            <div key={star.id}>
              <ColonistUnload {...cargo} star={star} />
              <IndustryUnload {...cargo} star={star} />
            </div>
          ))}
        </div>
      )}
    </div>
  );
};
