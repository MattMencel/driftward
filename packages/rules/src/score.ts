import { systemPlanets } from './decks';
import { hexKey } from './hex';
import { type GameState, isWarship, VICTORY_POINTS } from './state';

export const controlledPlanets = (
  state: Pick<GameState, 'colonies' | 'fleets' | 'map' | 'decks'>,
  player: number,
) => {
  const held = state.colonies
    .filter((c) => c.controller === player)
    .map((c) => ({ star: c.star, planet: c.planet }));
  for (const star of state.map.stars) {
    const planets = systemPlanets(state.decks, star.id);
    if (!planets) continue;
    const armed = (owner: number) =>
      state.fleets.some(
        (f) =>
          f.owner === owner &&
          hexKey(f.hex) === hexKey(star.hex) &&
          f.ships.some((s) => isWarship(s.type)),
      );
    if (!armed(player)) continue;
    if (
      state.fleets.some(
        (f) => f.owner !== player && armed(f.owner) && hexKey(f.hex) === hexKey(star.hex),
      )
    )
      continue;
    planets.forEach((_, planet) => {
      if (!state.colonies.some((c) => c.star === star.id && c.planet === planet))
        held.push({ star: star.id, planet });
    });
  }
  return held;
};

export const score = (
  state: Pick<GameState, 'colonies' | 'fleets' | 'map' | 'decks'>,
  player: number,
): number =>
  controlledPlanets(state, player).reduce((sum, ref) => {
    const planet = systemPlanets(state.decks, ref.star)![ref.planet]!;
    return sum + VICTORY_POINTS[planet.habitability];
  }, 0);
