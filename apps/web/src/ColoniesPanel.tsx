import {
  type GameView,
  isProductionTurn,
  type Order,
  populationCap,
  starById,
} from '@driftward/rules';
import type { CSSProperties } from 'react';
import { HABITABILITY_COLOUR, SPECTRAL_COLOUR, toCss } from './board/palette';
import { ColonyBuild } from './ColonyBuild';
import { colonyBudget } from './colonyBudget';
import { PlanetsList } from './PlanetsList';
import type { Plan } from './researchPlan';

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
  return (
    <>
      <section className="colonies">
        {mine.map((c) => {
          const planet = view.systems[c.star]![c.planet]!;
          const star = starById(view.map, c.star);
          const { left } = colonyBudget(view, orders, plan, c);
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
                <ColonyBuild
                  view={view}
                  orders={orders}
                  setOrders={setOrders}
                  plan={plan}
                  colony={c}
                  onPlanTab={onPlanTab}
                />
              )}
            </div>
          );
        })}
      </section>
      <PlanetsList view={view} onStar={onStar} />
    </>
  );
};
