import { type GameView, isProductionTurn } from '@driftward/rules';
import { nextProductionTurn } from './production';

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
