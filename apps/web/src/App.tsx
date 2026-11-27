import { useMemo, useState } from 'react';
import { generateMap, type PlayerCount } from '@driftward/rules';
import { Board } from './Board';

const initialSeed = (): number => {
  const fromUrl = Number(new URLSearchParams(window.location.search).get('seed'));
  return Number.isInteger(fromUrl) && fromUrl > 0 ? fromUrl : Math.floor(Math.random() * 1e9);
};

export const App = () => {
  const [players, setPlayers] = useState<PlayerCount>(4);
  const [seed, setSeed] = useState(initialSeed);
  const map = useMemo(() => generateMap(players, seed), [players, seed]);

  const reroll = () => {
    const next = Math.floor(Math.random() * 1e9);
    window.history.replaceState(null, '', `?seed=${next}`);
    setSeed(next);
  };

  return (
    <div className="app">
      <header>
        <span className="title">DRIFTWARD</span>
        <label>
          Players{' '}
          <select value={players} onChange={(e) => setPlayers(Number(e.target.value) as PlayerCount)}>
            <option value={2}>2</option>
            <option value={3}>3</option>
            <option value={4}>4</option>
          </select>
        </label>
        <button onClick={reroll}>New map</button>
        <span className="seed">
          seed {seed} · {map.stars.length} stars · {map.nebulae.length} nebulae
        </span>
      </header>
      <Board map={map} />
    </div>
  );
};
