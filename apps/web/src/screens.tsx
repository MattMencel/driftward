import type { GameState, PlayerCount } from '@driftward/rules';
import { useState } from 'react';
import { PLAYER_CSS } from './hexmath';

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
}

export const Setup = ({
  onStart,
  canResume,
  onResume,
}: {
  onStart: (c: SetupChoice) => void;
  canResume: boolean;
  onResume: () => void;
}) => {
  const [players, setPlayers] = useState<PlayerCount>(2);
  const [lastTurn, setLastTurn] = useState(44);
  const [names, setNames] = useState(['', '', '', '']);
  const [seed, setSeed] = useState(() => Math.floor(Math.random() * 1e9));

  return (
    <div className="screen">
      <h1>DRIFTWARD</h1>
      {canResume && (
        <button type="button" className="primary" onClick={onResume}>
          Resume saved game
        </button>
      )}
      <div className="setup">
        <label>
          Players
          <select
            value={players}
            onChange={(e) => setPlayers(Number(e.target.value) as PlayerCount)}
          >
            <option value={2}>2</option>
            <option value={3}>3</option>
            <option value={4}>4</option>
          </select>
        </label>
        <label>
          Length
          <select value={lastTurn} onChange={(e) => setLastTurn(Number(e.target.value))}>
            {PRESETS.map((p) => (
              <option key={p.turns} value={p.turns}>
                {p.label} ({p.turns} turns)
              </option>
            ))}
          </select>
        </label>
        {Array.from({ length: players }, (_, i) => (
          <label key={i}>
            <span style={{ color: PLAYER_CSS[i] }}>Player {i + 1}</span>
            <input
              value={names[i]}
              placeholder={`Player ${i + 1}`}
              onChange={(e) => setNames(names.map((n, j) => (j === i ? e.target.value : n)))}
            />
          </label>
        ))}
        <label>
          Seed
          <input
            type="number"
            value={seed}
            onChange={(e) => setSeed(Number(e.target.value) || 1)}
          />
        </label>
      </div>
      <button
        type="button"
        className="primary"
        onClick={() =>
          onStart({
            players,
            lastTurn,
            seed,
            names: names.slice(0, players).map((n, i) => n.trim() || `Player ${i + 1}`),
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
      <table className="scores">
        <tbody>
          {state.players.map((p) => (
            <tr key={p.id}>
              <td style={{ color: PLAYER_CSS[p.id] }}>
                {p.name}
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
