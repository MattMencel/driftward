import type { GameView, Order } from '@driftward/rules';
import { useState } from 'react';
import { orderText } from './describe';

export const OrdersFooter = ({
  view,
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
  orders: Order[];
  errors: readonly string[];
  setOrders: (orders: Order[]) => void;
  onQuit: () => void;
  unspent: number;
  nextProduction: number | null;
  onSpend: () => void;
  onSubmit: () => void;
}) => {
  const [open, setOpen] = useState(false);
  const [guard, setGuard] = useState(false);
  return (
    <footer className={open ? 'panel-foot open' : 'panel-foot'}>
      {guard && (
        <div className="drawer guard" role="alertdialog" aria-labelledby="guard-title">
          <strong id="guard-title">{unspent} capacity will be lost</strong>
          <p className="muted">
            Unspent output doesn't carry over.
            {nextProduction === null
              ? ' This is the last production turn.'
              : ` The next production turn is ${nextProduction}.`}
          </p>
          <div className="row">
            <button type="button" onClick={onSubmit}>
              End turn anyway
            </button>
            <button
              type="button"
              className="primary"
              onClick={() => {
                setGuard(false);
                onSpend();
              }}
            >
              Spend it
            </button>
          </div>
        </div>
      )}
      {open && (
        <div className="drawer" id="orders-drawer">
          <span className="label">Orders this turn</span>
          {orders.length === 0 && <p className="muted">No orders yet.</p>}
          <ul className="orders">
            {orders.map((o, i) => (
              <li key={i}>
                <span>{orderText(view, o)}</span>
                <button
                  type="button"
                  aria-label="Remove order"
                  onClick={() => setOrders(orders.filter((_, j) => j !== i))}
                >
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
        </div>
      )}
      <div className="foot-bar">
        <button type="button" onClick={onQuit}>
          Quit
        </button>
        <button
          type="button"
          className="count"
          aria-expanded={open}
          aria-controls="orders-drawer"
          onClick={() => setOpen(!open)}
        >
          <strong>{orders.length}</strong> order{orders.length === 1 ? '' : 's'}
          {errors.length > 0 && <span className="warn"> · {errors.length} to fix</span>}{' '}
          {open ? '▾' : '▴'}
        </button>
        <button
          type="button"
          className="primary"
          disabled={errors.length > 0}
          onClick={() => (unspent > 0 ? setGuard(true) : onSubmit())}
        >
          End turn
        </button>
      </div>
    </footer>
  );
};
