import {
  type BuildItem,
  PRICES,
  type Research,
  remainingCost,
  researchBlocker,
  TECH_IDS,
  TECHS,
  type TechId,
  techCost,
  UNIT_TECH,
} from '@driftward/rules';

const UNIT_INFO: Readonly<Record<BuildItem, readonly [string, string]>> = {
  transport: ['Transport', 'Carries 1 population from this colony. Unarmed.'],
  freight: ['Freight', 'A Transport carrying 1 Industry out of this colony.'],
  scout: ['Scout', 'Fast and unarmed, with a long scanner range and no supply limit.'],
  frigate: ['Frigate', 'Light warship.'],
  cruiser: ['Cruiser', 'Medium warship.'],
  dreadnought: ['Dreadnought', 'Heavy warship.'],
  industry: ['Industry', 'Adds 1 Output from the next production turn, 2 on a Rich planet.'],
  defense: ['Defense Battery', 'Light colony defense. Fights like a Frigate and never moves.'],
  heavy: ['Heavy Battery', 'Medium colony defense. Fights like a Cruiser and never moves.'],
  fortress: ['Fortress', 'Heavy colony defense. Fights like a Dreadnought and never moves.'],
  shield: ['Planetary Shield', 'Makes attacks on the colony much less effective. One per colony.'],
};

export const leadsTo = (id: TechId): TechId[] => {
  const t = TECHS[id];
  return TECH_IDS.filter(
    (o) =>
      TECHS[o].requires === id ||
      (TECHS[o].track === t.track && TECHS[o].level === t.level + 1 && !TECHS[o].requires),
  );
};

export const TechTip = ({
  research,
  id,
  paying,
}: {
  research: Research;
  id: TechId;
  paying: number;
}) => {
  const t = TECHS[id];
  const owned = research.owned.includes(id);
  const blocker = owned ? null : researchBlocker(research, id);
  const cost = techCost(research, id);
  const paid = cost - remainingCost(research, id);
  const next = leadsTo(id);
  return (
    <span className="tip" role="tooltip">
      <span className="tip-head">
        <strong>{t.name}</strong>
        <span className="muted">
          {t.track} · L{t.level}
        </span>
      </span>
      <span>{t.summary}</span>
      {owned ? (
        <span className="muted">Researched</span>
      ) : (
        <>
          <span className="bar">
            <i style={{ width: `${(paid / cost) * 100}%` }} />
          </span>
          <span className="tip-head muted">
            <span>
              {paid} of {cost} paid
            </span>
            {paying > 0 && <span>+{paying} this turn</span>}
          </span>
        </>
      )}
      {blocker && <span className="warn">{blocker}</span>}
      {next.length > 0 && (
        <span className="muted">Leads to {next.map((o) => TECHS[o].name).join(' · ')}</span>
      )}
    </span>
  );
};

export const BuildTip = ({ item, left }: { item: BuildItem; left: number }) => {
  const [name, text] = UNIT_INFO[item];
  const needs = UNIT_TECH[item];
  const more = Math.max(0, Math.floor(left / PRICES[item]));
  return (
    <span className="tip inline" role="tooltip">
      <span className="tip-head">
        <strong>{name}</strong>
        <span className="muted">cost {PRICES[item]}</span>
      </span>
      <span>{text}</span>
      <span className="muted">
        {more > 0 ? `Can afford ${more} more (${left} left)` : `Nothing left to spend`}
        {needs ? ` · needs ${TECHS[needs].name}` : ''}
      </span>
    </span>
  );
};
