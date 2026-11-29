import {
  type BuildItem,
  type ColonyView,
  type GameView,
  isProductionTurn,
  type Order,
  PRICES,
  starById,
  TECHS,
  type TechId,
} from '@driftward/rules';
import { useState } from 'react';
import { BUILD_ITEMS, colonyBudget, SHIP_ITEMS } from './colonyBudget';
import { Chit, Chits } from './icons/Icon';
import type { Plan } from './researchPlan';
import { BuildTip } from './tips';

export const ColonyBuild = ({
  view,
  orders,
  setOrders,
  plan,
  colony: c,
  onPlanTab,
}: {
  view: GameView;
  orders: Order[];
  setOrders: (orders: Order[]) => void;
  plan: Plan;
  colony: ColonyView;
  onPlanTab: () => void;
}) => {
  const [hover, setHover] = useState<BuildItem | null>(null);
  const production = isProductionTurn(view.turn, view.lastTurn);
  const star = starById(view.map, c.star);
  const b = colonyBudget(view, orders, plan, c);
  const { items, research, building, researching, left, output: out } = b;
  const spent = building + researching;
  const share = (n: number) => `${(n / Math.max(1, out, spent)) * 100}%`;
  const buildable = BUILD_ITEMS.filter((k) => b.offered(k) && !b.blocked(k)?.startsWith('needs'));
  return (
    <div className="inner">
      <Chits
        items={[
          ['industry', c.industry ?? 0],
          ['defense', c.batteries?.defense ?? 0],
          ['heavy', c.batteries?.heavy ?? 0],
          ['fortress', c.batteries?.fortress ?? 0],
          ['shield', c.shield ? 1 : 0],
        ]}
        owner={view.player}
      />
      {production ? (
        <>
          <div className="budget">
            Output {out} · build {building} · research {researching} · left {left}
            <div className={spent > out ? 'bar over' : 'bar'}>
              <i style={{ width: share(building) }} />
              <i
                className="research"
                style={{ left: share(building), width: share(researching) }}
              />
            </div>
          </div>
          <div className="block">
            <span className="label">Production · {building}</span>
          </div>
          <div className="tray">
            {buildable.map((k) => {
              const n = items[k] ?? 0;
              return (
                <span key={k} className={n === 0 ? 'slot zero' : 'slot'}>
                  <button
                    type="button"
                    className="slot-add"
                    aria-label={`Build one more ${k}, cost ${PRICES[k]}`}
                    onClick={() => setOrders(b.setBuild({ ...items, [k]: n + 1 }))}
                    onMouseEnter={() => setHover(k)}
                    onMouseLeave={() => setHover(null)}
                    onFocus={() => setHover(k)}
                    onBlur={() => setHover(null)}
                  >
                    <Chit name={k} count={n} owner={view.player} />
                  </button>
                  {n > 0 && (
                    <button
                      type="button"
                      className="slot-remove"
                      aria-label={`Build one fewer ${k}`}
                      onClick={() => setOrders(b.setBuild({ ...items, [k]: n - 1 }))}
                    >
                      −
                    </button>
                  )}
                  <span className="slot-price">{PRICES[k]}</span>
                </span>
              );
            })}
          </div>
          {hover && <BuildTip item={hover} left={left} />}
          {SHIP_ITEMS.some((k) => (items[k] ?? 0) > 0) && (
            <p className="note">Ships join a new fleet here on turn {view.turn + 1}.</p>
          )}
          <div className="block research-share">
            <span className="label">Research · {researching}</span>
            {plan.length === 0 ? (
              <p className="note">
                Your research plan is empty.{' '}
                <button type="button" className="link" onClick={onPlanTab}>
                  Pick technologies
                </button>
              </p>
            ) : (
              <>
                <div className="slider">
                  <input
                    id={`research-${c.id}`}
                    type="range"
                    min={0}
                    max={b.researchMax}
                    value={researching}
                    aria-label={`Output from ${star.name} to research`}
                    onChange={(e) => setOrders(b.setResearch(Number(e.target.value)))}
                  />
                  <span className="num">
                    {researching} of {out - building}
                  </span>
                </div>
                {researching > 0 && (
                  <p className="note">
                    Goes to{' '}
                    {(Object.entries(research) as [TechId, number][])
                      .map(([id, n]) => `${TECHS[id].name} ${n}`)
                      .join(' · ')}
                  </p>
                )}
              </>
            )}
          </div>
        </>
      ) : (
        <p className="note">Building opens on production turns.</p>
      )}
    </div>
  );
};
