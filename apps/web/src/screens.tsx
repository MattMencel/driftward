import {
  DEFAULT_GOAL_TARGETS,
  type GameState,
  type PlayerCount,
  type VictoryGoal,
} from '@driftward/rules';
import { type CSSProperties, useState } from 'react';
import { PLAYER_CSS } from './board/palette';
import { PlayerMark, Segmented, Stepper } from './controls';

const PRESETS = [
  { label: 'Short', turns: 24 },
  { label: 'Standard', turns: 44 },
  { label: 'Long', turns: 60 },
];

export interface SetupChoice {
  players: PlayerCount;
  lastTurn: number;
  seed: number;
  names: string[];
  goal: VictoryGoal | null;
}

const PLAYER_COUNTS: readonly PlayerCount[] = [2, 3, 4];

const GOAL_LABEL: Record<VictoryGoal['kind'], string> = {
  prime: 'Prime worlds',
  population: 'Population',
};

const REASON: Record<NonNullable<GameState['result']>['reason'], string> = {
  turns: 'The last turn is over.',
  elimination: 'Every rival was eliminated.',
  goal: 'The victory goal was reached.',
};

export const Setup = ({
  onStart,
  saved,
  onResume,
}: {
  onStart: (c: SetupChoice) => void;
  saved: GameState | null;
  onResume: () => void;
}) => {
  const [players, setPlayers] = useState<PlayerCount>(2);
  const [lastTurn, setLastTurn] = useState(44);
  const [names, setNames] = useState(['', '', '', '']);
  const [seed, setSeed] = useState(() => Math.floor(Math.random() * 1e9));
  const [goalKind, setGoalKind] = useState<VictoryGoal['kind'] | 'none'>('none');
  const [target, setTarget] = useState<number | null>(null);
  const goalTarget =
    goalKind === 'none' ? null : (target ?? DEFAULT_GOAL_TARGETS[goalKind][players]);

  return (
    <div className="screen">
      <h1>DRIFTWARD</h1>
      <p className="subtitle">Colonize the unknown</p>
      {saved && (
        <div className="resume card">
          <div>
            <strong>Saved game</strong>
            <small>
              Turn {saved.turn} of {saved.lastTurn} ·{' '}
              {saved.players.map((p) => p.name).join(' vs ')}
            </small>
          </div>
          <button type="button" onClick={onResume}>
            Resume
          </button>
        </div>
      )}
      <div className="setup frame">
        <div className="field">
          <span className="label">Players</span>
          <Segmented
            label="Players"
            full
            value={players}
            options={PLAYER_COUNTS.map((n) => [n, String(n)] as const)}
            onChange={(n) => {
              setPlayers(n);
              setTarget(null);
            }}
          />
        </div>
        <div className="field">
          <span className="label">Length</span>
          <Segmented
            label="Length"
            full
            value={lastTurn}
            options={PRESETS.map((p) => [p.turns, `${p.label} · ${p.turns}`] as const)}
            onChange={setLastTurn}
          />
        </div>
        <div className="field">
          <span className="label">Commanders</span>
          <div className="commanders">
            {Array.from({ length: players }, (_, i) => (
              <label
                key={i}
                className="commander card"
                style={{ '--pc': PLAYER_CSS[i] } as CSSProperties}
              >
                <PlayerMark player={i} size={18} />
                <input
                  value={names[i]}
                  placeholder={`Player ${i + 1}`}
                  aria-label={`Player ${i + 1} name`}
                  onChange={(e) => setNames(names.map((n, j) => (j === i ? e.target.value : n)))}
                />
              </label>
            ))}
          </div>
        </div>
        <div className="field">
          <span className="label">Victory</span>
          <Segmented
            label="Victory"
            full
            value={goalKind}
            options={[
              ['none', 'Score at end'],
              ['prime', GOAL_LABEL.prime],
              ['population', GOAL_LABEL.population],
            ]}
            onChange={(k) => {
              setGoalKind(k);
              setTarget(null);
            }}
          />
          {goalTarget !== null && (
            <div className="target">
              First to reach
              <Stepper label="Victory target" min={1} value={goalTarget} onChange={setTarget} />
            </div>
          )}
        </div>
        <details className="advanced">
          <summary>Advanced</summary>
          <label>
            Seed
            <input
              type="number"
              value={seed}
              onChange={(e) => setSeed(Number(e.target.value) || 1)}
            />
          </label>
        </details>
      </div>
      <button
        type="button"
        className="primary go"
        onClick={() =>
          onStart({
            players,
            lastTurn,
            seed,
            names: names.slice(0, players).map((n, i) => n.trim() || `Player ${i + 1}`),
            goal: goalKind === 'none' ? null : { kind: goalKind, target: goalTarget! },
          })
        }
      >
        Start game
      </button>
    </div>
  );
};

export const Handoff = ({
  state,
  player,
  onReady,
}: {
  state: GameState;
  player: number;
  onReady: () => void;
}) => (
  <div className="screen">
    <p className="muted">
      Turn {state.turn} of {state.lastTurn}
    </p>
    <PlayerMark player={player} size={40} />
    <h2 style={{ color: PLAYER_CSS[player] }}>Pass to {state.players[player]!.name}</h2>
    <p className="muted">Everyone else, look away.</p>
    <button type="button" className="primary" onClick={onReady}>
      I'm {state.players[player]!.name}
    </button>
  </div>
);

export const GameOver = ({ state, onNew }: { state: GameState; onNew: () => void }) => {
  const result = state.result!;
  return (
    <div className="screen">
      <h2>Game over</h2>
      <p className="muted">{REASON[result.reason]}</p>
      <table className="scores">
        <tbody>
          {state.players.map((p) => (
            <tr key={p.id}>
              <td style={{ color: PLAYER_CSS[p.id] }}>
                <PlayerMark player={p.id} /> {p.name}
                {result.winners.includes(p.id) ? ' 🏆' : ''}
              </td>
              <td>{result.scores[p.id]} VP</td>
            </tr>
          ))}
        </tbody>
      </table>
      <button type="button" className="primary" onClick={onNew}>
        New game
      </button>
    </div>
  );
};
