import { systemPlanets } from './decks';
import { hexKey } from './hex';
import {
  type GameResult,
  type GameState,
  isWarship,
  type PlayerState,
  VICTORY_POINTS,
  type VictoryGoal,
} from './state';

type Board = Pick<GameState, 'colonies' | 'fleets' | 'map' | 'decks'>;

export const controlledPlanets = (state: Board, player: number) => {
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

export const score = (state: Board, player: number): number =>
  controlledPlanets(state, player).reduce((sum, ref) => {
    const planet = systemPlanets(state.decks, ref.star)![ref.planet]!;
    return sum + VICTORY_POINTS[planet.habitability];
  }, 0);

export const goalProgress = (state: Board, player: number, goal: VictoryGoal): number =>
  goal.kind === 'population'
    ? state.colonies
        .filter((c) => c.controller === player)
        .reduce((sum, c) => sum + c.population, 0)
    : controlledPlanets(state, player).filter(
        (ref) => systemPlanets(state.decks, ref.star)![ref.planet]!.habitability === 'prime',
      ).length;

export const gameResult = (
  state: Board & Pick<GameState, 'turn' | 'lastTurn' | 'goal'>,
  players: readonly PlayerState[],
): GameResult | null => {
  const standing = players.filter((p) => !p.eliminated);
  const scores = players.map((p) => (p.eliminated ? 0 : score(state, p.id)));
  const best = (ids: readonly number[]) => {
    const top = Math.max(...ids.map((id) => scores[id]!), 0);
    return ids.filter((id) => scores[id] === top);
  };
  if (standing.length <= 1)
    return { scores, winners: standing.map((p) => p.id), reason: 'elimination' };
  const { goal } = state;
  if (goal) {
    const margin = new Map(
      standing.map((p) => [p.id, goalProgress(state, p.id, goal) - goal.target]),
    );
    const reached = standing.filter((p) => margin.get(p.id)! >= 0).map((p) => p.id);
    if (reached.length > 0) {
      const furthest = Math.max(...reached.map((id) => margin.get(id)!));
      const leaders = reached.filter((id) => margin.get(id) === furthest);
      return { scores, winners: best(leaders), reason: 'goal' };
    }
  }
  if (state.turn >= state.lastTurn)
    return { scores, winners: best(standing.map((p) => p.id)), reason: 'turns' };
  return null;
};
