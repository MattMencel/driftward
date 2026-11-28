import { type GameView, isProductionTurn } from '@driftward/rules';
import type { Budget } from './production';
import { nextProductionTurn, unspent } from './production';

const TRACK = 8;

export const TurnTrack = ({ view }: { view: GameView }) => {
  const next = nextProductionTurn(view.turn, view.lastTurn);
  const turns = Array.from({ length: TRACK }, (_, i) => view.turn + i).filter(
    (t) => t <= view.lastTurn,
  );
  return (
    <div className="turn-track">
      {turns.map((t) => (
        <span
          key={t}
          className={[
            isProductionTurn(t, view.lastTurn) ? 'prod' : '',
            t === view.turn ? 'now' : '',
          ].join(' ')}
        >
          {t}
        </span>
      ))}
      {!isProductionTurn(view.turn, view.lastTurn) && (
        <em>{next === null ? 'No production left' : `Production in ${next - view.turn}`}</em>
      )}
    </div>
  );
};

export const ProductionBanner = ({ all, onGo }: { all: readonly Budget[]; onGo: () => void }) => {
  const left = unspent(all);
  const total = all.reduce((sum, b) => sum + b.output, 0);
  if (left === 0)
    return <div className="prod-banner done">Production turn · all {total} capacity assigned</div>;
  return (
    <div className="prod-banner">
      <div>
        <strong>Production turn</strong>
        <span>
          {left} of {total} capacity unspent
          {all
            .filter((b) => b.output > b.spent)
            .map((b) => ` · ${b.name} ${b.output - b.spent}`)
            .join('')}
        </span>
      </div>
      <button type="button" onClick={onGo}>
        Colonies
      </button>
    </div>
  );
};
