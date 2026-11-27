import { useCallback, useMemo, useState } from 'react';
import { createDeckState, generateMap, revealSystem, type PlayerCount } from '@driftward/rules';
import { Board } from './Board';

const initialSeed = (): number => {
  const fromUrl = Number(new URLSearchParams(window.location.search).get('seed'));
  return Number.isInteger(fromUrl) && fromUrl > 0 ? fromUrl : Math.floor(Math.random() * 1e9);
};

export const App = () => {
  const [players, setPlayers] = useState<PlayerCount>(4);
  const [seed, setSeed] = useState(initialSeed);
  const map = useMemo(() => generateMap(players, seed), [players, seed]);
  const [decks, setDecks] = useState(() => createDeckState(seed));

  const start = (nextPlayers: PlayerCount, nextSeed: number) => {
    window.history.replaceState(null, '', `?seed=${nextSeed}`);
    setPlayers(nextPlayers);
    setSeed(nextSeed);
    setDecks(createDeckState(nextSeed));
  };

  const explore = useCallback(
    (starId: string) => {
      const star = map.stars.find((s) => s.id === starId);
      if (star) setDecks((d) => revealSystem(d, star));
    },
    [map],
  );

  const revealedCount = Object.keys(decks.revealed).length;

  return (
    <div className="app">
      <header>
        <span className="title">DRIFTWARD</span>
        <label>
          Players{' '}
          <select
            value={players}
            onChange={(e) => start(Number(e.target.value) as PlayerCount, seed)}
          >
            <option value={2}>2</option>
            <option value={3}>3</option>
            <option value={4}>4</option>
          </select>
        </label>
        <button onClick={() => start(players, Math.floor(Math.random() * 1e9))}>New map</button>
        <span className="seed">
          seed {seed} · {map.stars.length} stars · {revealedCount} explored · click a star to explore
        </span>
      </header>
      <Board map={map} decks={decks} onExplore={explore} />
    </div>
  );
};
