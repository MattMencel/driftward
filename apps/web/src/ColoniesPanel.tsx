import {
  type BuildItem,
  type GameView,
  has,
  isProductionTurn,
  type Order,
  PRICES,
  populationCap,
  projectColony,
  researchAfter,
  starById,
  UNIT_TECH,
} from '@driftward/rules';
import { useState } from 'react';
import { Chit, Chits } from './icons/Icon';
import { without } from './orderList';
import { PlanetsList } from './PlanetsList';
import { ResearchPayments } from './ResearchPanel';
import { BuildTip } from './tips';

const SHIP_ITEMS: BuildItem[] = [
  'transport',
  'freight',
  'scout',
  'frigate',
  'cruiser',
  'dreadnought',
];

const BUILD_ITEMS: BuildItem[] = [
  'transport',
  'scout',
  'freight',
  'frigate',
  'cruiser',
  'dreadnought',
  'industry',
  'defense',
  'heavy',
  'fortress',
  'shield',
];

export const ColoniesPanel = ({
  view,
  orders,
  setOrders,
  onStar,
}: {
  view: GameView;
  orders: Order[];
  setOrders: (orders: Order[]) => void;
  onStar: (star: string) => void;
}) => {
  const production = isProductionTurn(view.turn, view.lastTurn);
  const unlocked = researchAfter(view, orders);
  const [hover, setHover] = useState<readonly [string, BuildItem] | null>(null);
  if (!view.colonies.some((c) => c.controller === view.player)) {
    return (
      <>
        <section>
          <p className="muted">No colonies yet. Unload colonists at a planet to found one.</p>
        </section>
        <PlanetsList view={view} onStar={onStar} />
      </>
    );
  }
  return (
    <>
      <section>
        {view.colonies
          .filter((c) => c.controller === view.player)
          .map((c) => {
            const planet = view.systems[c.star]![c.planet]!;
            const projection = projectColony(
              { ...c, population: c.population ?? 0, industry: c.industry ?? 0 },
              planet,
            );
            const build = orders.find((o) => o.type === 'build' && o.colony === c.id);
            const items = build && build.type === 'build' ? build.items : {};
            const research = build && build.type === 'build' ? (build.research ?? {}) : {};
            const building = BUILD_ITEMS.reduce((sum, k) => sum + PRICES[k] * (items[k] ?? 0), 0);
            const researching = Object.values(research).reduce((sum, n) => sum + (n ?? 0), 0);
            const spent = building + researching;
            const share = (n: number) => `${(n / Math.max(1, projection.output, spent)) * 100}%`;
            const setBuild = (next: typeof items, paying: typeof research) =>
              setOrders([
                ...without(orders, 'build', c.id),
                {
                  type: 'build',
                  colony: c.id,
                  items: next,
                  ...(Object.keys(paying).length > 0 ? { research: paying } : {}),
                },
              ]);
            const buildable = BUILD_ITEMS.filter((k) => {
              const needs = UNIT_TECH[k];
              if (needs && !has(unlocked, needs)) return false;
              if (k === 'freight') return (c.industry ?? 0) > 0;
              return k !== 'shield' || !c.shield;
            });
            return (
              <div key={c.id} className="colony">
                <div className="row">
                  <strong>{starById(view.map, c.star).name}</strong>
                  <span className="muted">
                    {planet.habitability} · pop{' '}
                    <span className="num">
                      {c.population}/{populationCap(view.research, planet)}
                    </span>
                  </span>
                </div>
                <div className="row muted">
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
                </div>
                {production ? (
                  <>
                    <div className="budget">
                      Output {projection.output} · build {building} · research {researching} · left{' '}
                      {projection.output - spent}
                      <div className={spent > projection.output ? 'bar over' : 'bar'}>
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
                              onClick={() => setBuild({ ...items, [k]: n + 1 }, research)}
                              onMouseEnter={() => setHover([c.id, k])}
                              onMouseLeave={() => setHover(null)}
                              onFocus={() => setHover([c.id, k])}
                              onBlur={() => setHover(null)}
                            >
                              <Chit name={k} count={n} owner={view.player} />
                            </button>
                            {n > 0 && (
                              <button
                                type="button"
                                className="slot-remove"
                                aria-label={`Build one fewer ${k}`}
                                onClick={() => setBuild({ ...items, [k]: n - 1 }, research)}
                              >
                                −
                              </button>
                            )}
                            <span className="slot-price">{PRICES[k]}</span>
                          </span>
                        );
                      })}
                    </div>
                    {hover?.[0] === c.id && (
                      <BuildTip item={hover[1]} left={projection.output - spent} />
                    )}
                    {SHIP_ITEMS.some((k) => (items[k] ?? 0) > 0) && (
                      <p className="note">Ships join a new fleet here on turn {view.turn + 1}.</p>
                    )}
                    <ResearchPayments
                      view={view}
                      orders={orders}
                      research={research}
                      left={projection.output - spent}
                      onChange={(paying) => setBuild(items, paying)}
                    />
                  </>
                ) : (
                  <p className="note">Building opens on production turns.</p>
                )}
              </div>
            );
          })}
      </section>
      <PlanetsList view={view} onStar={onStar} />
    </>
  );
};
