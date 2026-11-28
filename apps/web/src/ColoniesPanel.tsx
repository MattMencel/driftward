import {
  type BuildItem,
  type ColonyView,
  type GameView,
  has,
  isProductionTurn,
  type Order,
  PRICES,
  populationCap,
  projectColony,
  researchAfter,
  starById,
  TECHS,
  type TechId,
  UNIT_TECH,
} from '@driftward/rules';
import { type CSSProperties, useState } from 'react';
import { HABITABILITY_COLOUR, SPECTRAL_COLOUR, toCss } from './board/palette';
import { Chit, Chits } from './icons/Icon';
import { without } from './orderList';
import { PlanetsList } from './PlanetsList';
import { applyPlan, type Plan, planCapacity, researchSpend } from './researchPlan';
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

const output = (view: GameView, c: ColonyView) =>
  projectColony(
    { ...c, population: c.population ?? 0, industry: c.industry ?? 0 },
    view.systems[c.star]![c.planet]!,
  ).output;

export const ColoniesPanel = ({
  view,
  orders,
  setOrders,
  plan,
  open,
  onOpen,
  onStar,
  onPlanTab,
}: {
  view: GameView;
  orders: Order[];
  setOrders: (orders: Order[]) => void;
  plan: Plan;
  open: string | null;
  onOpen: (colony: string | null) => void;
  onStar: (star: string) => void;
  onPlanTab: () => void;
}) => {
  const production = isProductionTurn(view.turn, view.lastTurn);
  const unlocked = researchAfter(view, orders);
  const [hover, setHover] = useState<readonly [string, BuildItem] | null>(null);
  const mine = view.colonies.filter((c) => c.controller === view.player);
  if (mine.length === 0) {
    return (
      <>
        <section>
          <p className="muted">No colonies yet. Unload colonists at a planet to found one.</p>
        </section>
        <PlanetsList view={view} onStar={onStar} />
      </>
    );
  }
  const amounts = mine.map((c) => [c.id, researchSpend(orders, c.id)] as const);
  const capacity = planCapacity(view.research, plan);
  return (
    <>
      <section className="colonies">
        {mine.map((c) => {
          const planet = view.systems[c.star]![c.planet]!;
          const star = starById(view.map, c.star);
          const out = output(view, c);
          const build = orders.find((o) => o.type === 'build' && o.colony === c.id);
          const items = build?.type === 'build' ? build.items : {};
          const research = build?.type === 'build' ? (build.research ?? {}) : {};
          const building = BUILD_ITEMS.reduce((sum, k) => sum + PRICES[k] * (items[k] ?? 0), 0);
          const researching = researchSpend(orders, c.id);
          const spent = building + researching;
          const left = out - spent;
          const share = (n: number) => `${(n / Math.max(1, out, spent)) * 100}%`;
          const others = amounts.reduce((sum, [id, n]) => sum + (id === c.id ? 0 : n), 0);
          const researchMax = Math.max(researching, Math.min(out - building, capacity - others));
          const setBuild = (next: typeof items) =>
            setOrders([
              ...without(orders, 'build', c.id),
              {
                type: 'build',
                colony: c.id,
                items: next,
                ...(Object.keys(research).length > 0 ? { research } : {}),
              },
            ]);
          const setResearch = (n: number) =>
            setOrders(
              applyPlan(
                orders,
                view.research,
                plan,
                amounts.map(([id, v]) => [id, id === c.id ? n : v] as const),
              ),
            );
          const buildable = BUILD_ITEMS.filter((k) => {
            const needs = UNIT_TECH[k];
            if (needs && !has(unlocked, needs)) return false;
            if (k === 'freight') return (c.industry ?? 0) > 0;
            return k !== 'shield' || !c.shield;
          });
          const isOpen = open === c.id;
          return (
            <div
              key={c.id}
              className={isOpen ? 'colony open' : 'colony'}
              style={
                {
                  '--c': toCss(SPECTRAL_COLOUR[star.spectral]),
                  '--h': toCss(HABITABILITY_COLOUR[planet.habitability]),
                } as CSSProperties
              }
            >
              <button
                type="button"
                className="band"
                aria-expanded={isOpen}
                onClick={() => onOpen(isOpen ? null : c.id)}
              >
                <span className="row">
                  <strong>{star.name}</strong>
                  <span>
                    <span className="hab">{planet.habitability}</span>
                    <span className="caret" aria-hidden="true">
                      {isOpen ? '▾' : '▸'}
                    </span>
                  </span>
                </span>
                <span className="row note">
                  <span>
                    {star.spectral} star
                    {planet.rich && <span className="rich"> · rich ×2</span>}
                  </span>
                  <span className="num">
                    pop {c.population}/{populationCap(view.research, planet)}
                    {production && (
                      <span className={left > 0 ? 'left' : 'left zero'}> · {left} left</span>
                    )}
                  </span>
                </span>
              </button>
              {isOpen && (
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
                                onClick={() => setBuild({ ...items, [k]: n + 1 })}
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
                                  onClick={() => setBuild({ ...items, [k]: n - 1 })}
                                >
                                  −
                                </button>
                              )}
                              <span className="slot-price">{PRICES[k]}</span>
                            </span>
                          );
                        })}
                      </div>
                      {hover?.[0] === c.id && <BuildTip item={hover[1]} left={left} />}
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
                                max={researchMax}
                                value={researching}
                                aria-label={`Output from ${star.name} to research`}
                                onChange={(e) => setResearch(Number(e.target.value))}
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
              )}
            </div>
          );
        })}
      </section>
      <PlanetsList view={view} onStar={onStar} />
    </>
  );
};
