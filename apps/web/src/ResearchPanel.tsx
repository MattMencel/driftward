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

const TRACKS: Track[] = ['drives', 'arms', 'industry'];

const paidThisPhase = (orders: readonly Order[], id: TechId) =>
  orders.reduce((sum, o) => sum + (o.type === 'build' ? (o.research?.[id] ?? 0) : 0), 0);

export const openTechs = (view: GameView): TechId[] =>
  TECH_IDS.filter((id) => researchBlocker(view.research, id) === null);

export const ResearchPanel = ({ view, orders }: { view: GameView; orders: readonly Order[] }) => (
  <section>
    <h3>Research</h3>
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
              <li
                key={id}
                className={owned ? 'owned' : blocker ? 'locked' : 'open'}
                title={blocker ?? tech.summary}
              >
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
  return (
    <div className="split">
      {(Object.keys(research) as TechId[]).map((id) => (
        <label key={id}>
          {TECHS[id].name}
          <input
            type="number"
            min={0}
            value={research[id] ?? 0}
            onChange={(e) => set(id, Number(e.target.value))}
          />
        </label>
      ))}
      {choices.length > 0 && left > 0 && (
        <label>
          research
          <select
            value=""
            onChange={(e) => {
              const id = e.target.value as TechId;
              const owed = remainingCost(view.research, id) - paidThisPhase(orders, id);
              set(id, Math.max(0, Math.min(owed, left)));
            }}
          >
            <option value="" disabled>
              add…
            </option>
            {choices.map((id) => (
              <option key={id} value={id}>
                {TECHS[id].name} ({remainingCost(view.research, id)})
              </option>
            ))}
          </select>
        </label>
      )}
    </div>
  );
};
