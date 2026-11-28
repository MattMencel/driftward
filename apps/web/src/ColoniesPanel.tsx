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
import { PLAYER_CSS } from './board/palette';
import { Counts } from './icons/Icon';
import { without } from './orderList';
import { ResearchPayments } from './ResearchPanel';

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

const LABELS: Partial<Record<BuildItem, string>> = {
  freight: 'industry transport',
  defense: 'defense battery',
  heavy: 'heavy battery',
};

export const ColoniesPanel = ({
  view,
  orders,
  setOrders,
}: {
  view: GameView;
  orders: Order[];
  setOrders: (orders: Order[]) => void;
}) => {
  const production = isProductionTurn(view.turn, view.lastTurn);
  const unlocked = researchAfter(view, orders);
  if (!view.colonies.some((c) => c.controller === view.player)) return null;
  return (
    <section>
      <h3>Colonies</h3>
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
          const spent =
            BUILD_ITEMS.reduce((sum, k) => sum + PRICES[k] * (items[k] ?? 0), 0) +
            Object.values(research).reduce((sum, n) => sum + (n ?? 0), 0);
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
                <Counts
                  items={[
                    ['industry', c.industry ?? 0],
                    ['defense', c.batteries?.defense ?? 0],
                    ['heavy', c.batteries?.heavy ?? 0],
                    ['fortress', c.batteries?.fortress ?? 0],
                    ['shield', c.shield ? 1 : 0],
                  ]}
                  colour={PLAYER_CSS[view.player]}
                />
              </div>
              {production && (
                <>
                  <div className="muted">
                    Output {projection.output} · spent {spent} · left {projection.output - spent}
                  </div>
                  <div className="split">
                    {buildable.map((k) => (
                      <label key={k}>
                        {LABELS[k] ?? k} ({PRICES[k]})
                        <input
                          type="number"
                          min={0}
                          value={items[k] ?? 0}
                          onChange={(e) =>
                            setBuild({ ...items, [k]: Number(e.target.value) }, research)
                          }
                        />
                      </label>
                    ))}
                  </div>
                  <ResearchPayments
                    view={view}
                    orders={orders}
                    research={research}
                    left={projection.output - spent}
                    onChange={(paying) => setBuild(items, paying)}
                  />
                </>
              )}
            </div>
          );
        })}
    </section>
  );
};
