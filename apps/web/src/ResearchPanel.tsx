import {
  type GameView,
  type Order,
  type Payments,
  remainingCost,
  researchBlocker,
  TECH_IDS,
  TECHS,
  type TechId,
  type Track,
} from '@driftward/rules';
import { Stepper } from './controls';
import { TechTip } from './tips';

const QUICK = [5, 10] as const;

const TRACKS: Track[] = ['drives', 'arms', 'industry'];

const paidThisPhase = (orders: readonly Order[], id: TechId) =>
  orders.reduce((sum, o) => sum + (o.type === 'build' ? (o.research?.[id] ?? 0) : 0), 0);

export const openTechs = (view: GameView): TechId[] =>
  TECH_IDS.filter((id) => researchBlocker(view.research, id) === null);

export const ResearchPanel = ({ view, orders }: { view: GameView; orders: readonly Order[] }) => (
  <section>
    {TRACKS.map((track) => (
      <div key={track} className="track">
        <div className="muted">{track}</div>
        <ul className="techs">
          {TECH_IDS.filter((id) => TECHS[id].track === track).map((id) => {
            const tech = TECHS[id];
            const owned = view.research.owned.includes(id);
            const blocker = owned ? null : researchBlocker(view.research, id);
            const left = remainingCost(view.research, id);
            const paying = paidThisPhase(orders, id);
            return (
              <li key={id} className={owned ? 'owned' : blocker ? 'locked' : 'open'}>
                <span>
                  L{tech.level} {tech.name}
                </span>
                <span className="muted">
                  {owned
                    ? 'researched'
                    : blocker
                      ? 'locked'
                      : `${left} to go${paying > 0 ? `, paying ${paying}` : ''}`}
                </span>
                <TechTip research={view.research} id={id} paying={paying} />
              </li>
            );
          })}
        </ul>
      </div>
    ))}
  </section>
);

export const ResearchPayments = ({
  view,
  orders,
  research,
  left,
  onChange,
}: {
  view: GameView;
  orders: readonly Order[];
  research: Payments;
  left: number;
  onChange: (research: Payments) => void;
}) => {
  const set = (id: TechId, amount: number) => {
    const next: Partial<Record<TechId, number>> = { ...research };
    if (amount > 0) next[id] = amount;
    else delete next[id];
    onChange(next);
  };
  const choices = openTechs(view).filter((id) => research[id] === undefined);
  const owed = (id: TechId) => remainingCost(view.research, id) - paidThisPhase(orders, id);
  return (
    <div className="payments block">
      <span className="label">
        Research · {Object.values(research).reduce((sum, n) => sum + (n ?? 0), 0)}
      </span>
      {(Object.keys(research) as TechId[]).map((id) => (
        <div key={id} className="row">
          <span>{TECHS[id].name}</span>
          <span className="quick">
            <Stepper
              label={`points to ${TECHS[id].name}`}
              value={research[id] ?? 0}
              max={(research[id] ?? 0) + Math.min(owed(id), Math.max(0, left))}
              onChange={(n) => set(id, n)}
            />
            {QUICK.map((step) => (
              <button
                type="button"
                key={step}
                disabled={Math.min(owed(id), left) <= 0}
                onClick={() => set(id, (research[id] ?? 0) + Math.min(step, owed(id), left))}
              >
                +{step}
              </button>
            ))}
            <button
              type="button"
              disabled={Math.min(owed(id), left) <= 0}
              onClick={() => set(id, (research[id] ?? 0) + Math.min(owed(id), left))}
            >
              Max
            </button>
          </span>
        </div>
      ))}
      {left > 0 && choices.length > 0 && (
        <div className="seg">
          {choices.map((id) => (
            <button
              type="button"
              key={id}
              onClick={() => set(id, Math.max(0, Math.min(owed(id), left)))}
            >
              + {TECHS[id].name} <span className="muted">{remainingCost(view.research, id)}</span>
            </button>
          ))}
        </div>
      )}
    </div>
  );
};
