import { type GameView, starById } from '@driftward/rules';
import { Fragment } from 'react';
import { HABITABILITY_COLOUR, PLAYER_CSS } from './board/palette';
import { Chits } from './icons/Icon';

const HABITABILITY_NAME = {
  prime: 'Prime',
  marginal: 'Marginal',
  hostile: 'Hostile',
  barren: 'Barren',
} as const;

const css = (colour: number) => `#${colour.toString(16).padStart(6, '0')}`;

export const SystemCard = ({
  view,
  star: id,
  onClose,
}: {
  view: GameView;
  star: string;
  onClose: () => void;
}) => {
  const star = starById(view.map, id);
  const planets = view.systems[id];
  const sensed = view.sensed[id];
  const colonies = view.colonies.filter((c) => c.star === id);
  const presence = view.presence.filter((p) => p.star === id);
  return (
    <section className="system">
      <div className="system-card">
        <header>
          <strong>{star.name}</strong>
          <span className="muted">
            class {star.spectral}{' '}
            <button type="button" aria-label="Close system card" onClick={onClose}>
              ✕
            </button>
          </span>
        </header>
        {planets && planets.length > 0 && (
          <table>
            <tbody>
              {planets.map((p, i) => {
                const colony = colonies.find((c) => c.planet === i);
                const b = colony?.batteries;
                const defended =
                  colony &&
                  ((b?.defense ?? 0) + (b?.heavy ?? 0) + (b?.fortress ?? 0) > 0 || colony.shield);
                return (
                  <Fragment key={i}>
                    <tr>
                      <td>
                        <span
                          className="pip"
                          style={
                            p.habitability === 'barren'
                              ? { border: '1px solid #8090ad', boxSizing: 'border-box' }
                              : { background: css(HABITABILITY_COLOUR[p.habitability]) }
                          }
                        />
                        {HABITABILITY_NAME[p.habitability]}
                        {p.rich ? <span className="muted"> · rich</span> : null}
                      </td>
                      <td className="num">cap {p.cap}</td>
                      <td>
                        {colony && (
                          <span className="owner" style={{ color: PLAYER_CSS[colony.controller] }}>
                            {view.players[colony.controller]!.name}
                            {colony.lastSeen < view.turn && (
                              <span className="muted num">T{colony.lastSeen}</span>
                            )}
                          </span>
                        )}
                      </td>
                    </tr>
                    {colony && defended && (
                      <tr>
                        <td colSpan={3} className="defences">
                          <Chits
                            owner={colony.controller}
                            items={[
                              ['defense', colony.batteries?.defense ?? 0],
                              ['heavy', colony.batteries?.heavy ?? 0],
                              ['fortress', colony.batteries?.fortress ?? 0],
                              ['shield', colony.shield ? 1 : 0],
                            ]}
                          />
                        </td>
                      </tr>
                    )}
                  </Fragment>
                );
              })}
            </tbody>
          </table>
        )}
        {planets && planets.length === 0 && <p className="note">No planets.</p>}
        {!planets && (
          <p className="note">
            {sensed === undefined
              ? 'Unexplored.'
              : sensed === 0
                ? 'No planets.'
                : `${sensed} planet${sensed === 1 ? '' : 's'} sensed. Send a ship to explore.`}
          </p>
        )}
        {presence.map((p) => (
          <p key={p.owner} className="note">
            <span style={{ color: PLAYER_CSS[p.owner] }}>{view.players[p.owner]!.name}</span>{' '}
            {p.lastSeen < view.turn ? `was seen here on turn ${p.lastSeen}` : 'is here'}.
          </p>
        ))}
      </div>
    </section>
  );
};
