import type { GameView } from '@driftward/rules';
import { useMemo, useState } from 'react';
import { HABITABILITY_COLOUR, PLAYER_CSS } from './board/palette';
import { Segmented } from './controls';
import { filterPlanets, knownPlanets, type PlanetFilter } from './planets';

const css = (colour: number) => `#${colour.toString(16).padStart(6, '0')}`;

export const PlanetsList = ({
  view,
  onStar,
}: {
  view: GameView;
  onStar: (star: string) => void;
}) => {
  const [filter, setFilter] = useState<PlanetFilter>('all');
  const all = useMemo(() => knownPlanets(view), [view]);
  const rows = filterPlanets(all, filter);
  const explored = all.filter((r) => r.kind === 'planet').length;
  const unexplored = all.length - explored;
  return (
    <section className="planets">
      <div className="row">
        <span className="label">Known planets</span>
        <Segmented
          label="Planet filter"
          value={filter}
          options={[
            ['all', 'All'],
            ['open', 'Open'],
            ['prime', 'Prime'],
          ]}
          onChange={setFilter}
        />
      </div>
      <p className="muted">
        {explored} explored · {unexplored} unexplored
      </p>
      {rows.length === 0 && <p className="muted">Nothing matches.</p>}
      <ul>
        {rows.map((r) => (
          <li key={r.kind === 'planet' ? r.name : r.star}>
            <button
              type="button"
              className={r.kind === 'unexplored' ? 'unexplored' : ''}
              onClick={() => onStar(r.star)}
            >
              {r.kind === 'planet' ? (
                <>
                  <span
                    className="pip"
                    style={
                      r.planet.habitability === 'barren'
                        ? { border: '1px solid #8090ad', boxSizing: 'border-box' }
                        : { background: css(HABITABILITY_COLOUR[r.planet.habitability]) }
                    }
                  />
                  <span>
                    {r.name}
                    {r.planet.rich ? <span className="muted"> · rich</span> : null}
                  </span>
                  <span className="muted">{r.planet.habitability}</span>
                  <span className="muted num">cap {r.planet.cap}</span>
                  <span>
                    {r.controller === null ? (
                      <span className="muted">open · {r.hexes} hex</span>
                    ) : (
                      <span style={{ color: PLAYER_CSS[r.controller] }}>
                        {r.controller === view.player
                          ? 'your colony'
                          : view.players[r.controller]!.name}
                        {r.controller !== view.player && r.lastSeen < view.turn
                          ? ` · T${r.lastSeen}`
                          : ''}
                      </span>
                    )}
                  </span>
                </>
              ) : (
                <>
                  <span className="pip" />
                  <span>
                    {r.name} · {r.count} planet{r.count === 1 ? '' : 's'}
                  </span>
                  <span>unexplored</span>
                  <span />
                  <span>{r.hexes} hex</span>
                </>
              )}
            </button>
          </li>
        ))}
      </ul>
    </section>
  );
};
