import type { GameView, Order } from '@driftward/rules';
import type { View } from './board/counters';
import { PLAYER_CSS } from './board/palette';
import { PlayerMark, Segmented } from './controls';
import { OrdersFooter } from './OrdersFooter';
import { TurnTrack } from './ProductionBanner';

export type Drawer = 'research' | 'log' | 'planets';

export const Hud = ({
  view,
  mode,
  onMode,
  hint,
  onNext,
  drawer,
  onDrawer,
  logCount,
  onFit,
  orders,
  errors,
  setOrders,
  onQuit,
  unspent,
  nextProduction,
  onSpend,
  onSubmit,
}: {
  view: GameView;
  mode: View;
  onMode: (mode: View) => void;
  hint: string | null;
  onNext: () => void;
  drawer: Drawer | null;
  onDrawer: (drawer: Drawer | null) => void;
  logCount: number;
  onFit: () => void;
  orders: Order[];
  errors: readonly string[];
  setOrders: (orders: Order[]) => void;
  onQuit: () => void;
  unspent: number;
  nextProduction: number | null;
  onSpend: () => void;
  onSubmit: () => void;
}) => (
  <header className="hud">
    <strong className="hud-player" style={{ color: PLAYER_CSS[view.player] }}>
      <PlayerMark player={view.player} /> {view.players[view.player]!.name}
    </strong>
    <TurnTrack view={view} />
    <Segmented
      label="View (V)"
      value={mode}
      options={[
        ['system', 'System'],
        ['counters', 'Counters'],
      ]}
      onChange={onMode}
    />
    {hint && (
      <button type="button" className="hud-next" onClick={onNext} title="Next (N)">
        {hint} · Next
      </button>
    )}
    <span className="seg">
      {(
        [
          ['research', 'Research'],
          ['planets', 'Planets'],
          ['log', `Log ${logCount}`],
        ] as const
      ).map(([id, text]) => (
        <button
          type="button"
          key={id}
          aria-pressed={drawer === id}
          className={drawer === id ? 'on' : ''}
          onClick={() => onDrawer(drawer === id ? null : id)}
        >
          {text}
        </button>
      ))}
    </span>
    <button type="button" onClick={onFit} title="Fit the map to the screen (F)">
      Fit
    </button>
    <div className="hud-orders">
      <OrdersFooter
        view={view}
        orders={orders}
        errors={errors}
        setOrders={setOrders}
        onQuit={onQuit}
        unspent={unspent}
        nextProduction={nextProduction}
        onSpend={onSpend}
        onSubmit={onSubmit}
      />
    </div>
  </header>
);
