import {
  type GameView,
  has,
  type Order,
  type Research,
  remainingCost,
  researchBlocker,
  starById,
  TECH_IDS,
  TECHS,
  type TechId,
  type Track,
  techCost,
} from '@driftward/rules';
import type { Plan } from './researchPlan';
import { Progress, TechTip } from './tips';

const TRACKS: readonly (readonly [Track, string])[] = [
  ['drives', 'speed · supply'],
  ['arms', 'warships · defenses'],
  ['industry', 'population · output'],
];

export const paidThisPhase = (orders: readonly Order[], id: TechId) =>
  orders.reduce((sum, o) => sum + (o.type === 'build' ? (o.research?.[id] ?? 0) : 0), 0);

const sources = (view: GameView, orders: readonly Order[], id: TechId) =>
  orders.flatMap((o) => {
    if (o.type !== 'build' || !o.research?.[id]) return [];
    const colony = view.colonies.find((c) => c.id === o.colony);
    const name = colony ? starById(view.map, colony.star).name : o.colony;
    return [[name, o.research[id]!] as const];
  });

const gate = (research: Research, track: Track, level: number) => {
  const opener = research.owned.find(
    (o) => TECHS[o].track === track && TECHS[o].level === level - 1,
  );
  return opener
    ? { open: true, text: `${TECHS[opener].name} opens L${level}` }
    : { open: false, text: `any L${level - 1} opens L${level}` };
};

const Node = ({
  view,
  orders,
  plan,
  id,
  onToggle,
}: {
  view: GameView;
  orders: readonly Order[];
  plan: Plan;
  id: TechId;
  onToggle: (id: TechId) => void;
}) => {
  const t = TECHS[id];
  const owned = has(view.research, id);
  const locked = !owned && researchBlocker(view.research, id) !== null;
  const cost = techCost(view.research, id);
  const paid = cost - remainingCost(view.research, id);
  const now = paidThisPhase(orders, id);
  const queued = plan.indexOf(id);
  const done = !owned && now > 0 && paid + now >= cost;
  const state = owned ? 'owned' : locked ? 'locked' : 'open';
  const needs = t.requires && !owned && !has(view.research, t.requires) ? t.requires : null;
  const discount =
    t.discount && !owned && !has(view.research, t.discount.after) ? t.discount : null;
  return (
    <button
      type="button"
      className={['node', state, done ? 'hot' : ''].join(' ')}
      aria-disabled={state !== 'open'}
      aria-label={`${t.name}${queued >= 0 ? `, plan position ${queued + 1}` : ''}`}
      onClick={() => state === 'open' && onToggle(id)}
    >
      {queued >= 0 && <span className="qbadge">{queued + 1}</span>}
      <span className="n">{t.name}</span>
      <span className="s">{t.summary}</span>
      {!owned && !locked && <Progress paid={paid} now={now} cost={cost} />}
      <span className="cost">
        {owned ? (
          <span>researched</span>
        ) : done ? (
          <span className="done">done next turn</span>
        ) : locked ? (
          <span>{cost}</span>
        ) : (
          <span className="num">
            {paid + now}/{cost}
          </span>
        )}
        {state === 'open' &&
          (now > 0 ? (
            <span className="num">+{now}</span>
          ) : (
            <span className="add">{queued >= 0 ? 'remove' : '+ plan'}</span>
          ))}
      </span>
      {needs && <span className={`req ${TECHS[needs].track}`}>needs {TECHS[needs].name}</span>}
      {discount && (
        <span className="disc">
          {discount.cost} after {TECHS[discount.after].name}
        </span>
      )}
      <TechTip research={view.research} id={id} paying={now} from={sources(view, orders, id)} />
    </button>
  );
};

const PlanList = ({
  view,
  orders,
  plan,
  onPlan,
}: {
  view: GameView;
  orders: readonly Order[];
  plan: Plan;
  onPlan: (plan: Plan) => void;
}) => {
  const total = plan.reduce((sum, id) => sum + paidThisPhase(orders, id), 0);
  const colonies = new Set(
    orders.flatMap((o) => (o.type === 'build' && o.research ? [o.colony] : [])),
  ).size;
  const move = (i: number, by: number) => {
    const next = [...plan];
    const [id] = next.splice(i, 1);
    next.splice(i + by, 0, id!);
    onPlan(next);
  };
  return (
    <div className="plan">
      <div className="row">
        <span className="label">Plan</span>
        {total > 0 && (
          <span className="note num">
            {total} this turn · {colonies} {colonies === 1 ? 'colony' : 'colonies'}
          </span>
        )}
      </div>
      {plan.length === 0 && (
        <p className="note">
          Pick technologies below. Colonies pay their research points into this list from the top.
        </p>
      )}
      <ol>
        {plan.map((id, i) => {
          const t = TECHS[id];
          const cost = techCost(view.research, id);
          const paid = cost - remainingCost(view.research, id);
          const now = paidThisPhase(orders, id);
          const left = cost - paid - now;
          return (
            <li key={id} className={t.track}>
              <span className="qn">{i + 1}</span>
              <span className="nm">{t.name}</span>
              <Progress paid={paid} now={now} cost={cost} />
              <span className="v num">
                {left <= 0 ? (
                  <span className="done">done</span>
                ) : now > 0 ? (
                  `+${now} · ${left}`
                ) : (
                  left
                )}
              </span>
              <span className="ops">
                <button
                  type="button"
                  aria-label={`Move ${t.name} up`}
                  disabled={i === 0}
                  onClick={() => move(i, -1)}
                >
                  ▲
                </button>
                <button
                  type="button"
                  aria-label={`Move ${t.name} down`}
                  disabled={i === plan.length - 1}
                  onClick={() => move(i, 1)}
                >
                  ▼
                </button>
                <button
                  type="button"
                  aria-label={`Remove ${t.name} from the plan`}
                  onClick={() => onPlan(plan.filter((p) => p !== id))}
                >
                  ✕
                </button>
              </span>
            </li>
          );
        })}
      </ol>
    </div>
  );
};

export const ResearchPanel = ({
  view,
  orders,
  plan,
  onPlan,
}: {
  view: GameView;
  orders: readonly Order[];
  plan: Plan;
  onPlan: (plan: Plan) => void;
}) => {
  const toggle = (id: TechId) =>
    onPlan(plan.includes(id) ? plan.filter((p) => p !== id) : [...plan, id]);
  return (
    <section className="research">
      <PlanList view={view} orders={orders} plan={plan} onPlan={onPlan} />
      {TRACKS.map(([track, blurb]) => {
        const ids = TECH_IDS.filter((id) => TECHS[id].track === track);
        const levels = [...new Set(ids.map((id) => TECHS[id].level))];
        return (
          <div key={track} className={`trk ${track}`}>
            <div className="trk-head">
              <span className="label">{track}</span>
              <span className="note">{blurb}</span>
            </div>
            {levels.map((level) => {
              const g = level > 1 ? gate(view.research, track, level) : null;
              return (
                <div key={level} className="tier-group">
                  {g && <div className={g.open ? 'gate open' : 'gate'}>{g.text}</div>}
                  <div className={g && !g.open ? 'tier lock' : 'tier'}>
                    <span className="lv">L{level}</span>
                    <div className="nodes">
                      {ids
                        .filter((id) => TECHS[id].level === level)
                        .map((id) => (
                          <Node
                            key={id}
                            view={view}
                            orders={orders}
                            plan={plan}
                            id={id}
                            onToggle={toggle}
                          />
                        ))}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        );
      })}
    </section>
  );
};
