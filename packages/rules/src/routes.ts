import { hexKey, neighbors, type Hex } from './hex';
import { inBounds, type GalaxyMap } from './map';

export interface RouteOptions {
  readonly speed: number;
  readonly allowed?: (hex: Hex) => boolean;
}

interface Node {
  readonly hex: Hex;
  readonly turns: number;
  readonly steps: number;
  readonly prev: Node | null;
}

const ahead = (a: Node, b: Node) => a.turns < b.turns || (a.turns === b.turns && a.steps < b.steps);

const sameHex = (a: Hex, b: Hex) => a.q === b.q && a.r === b.r;

export const nebulaSet = (map: GalaxyMap): Set<string> => new Set(map.nebulae.flat().map(hexKey));

export const planLeg = (
  map: GalaxyMap,
  from: Hex,
  to: Hex,
  options: RouteOptions,
): Hex[] | null => {
  const nebula = nebulaSet(map);
  const best = new Map<string, Node>();
  const start: Node = { hex: from, turns: 0, steps: 0, prev: null };
  best.set(hexKey(from), start);
  const open: Node[] = [start];
  let found: Node | null = null;
  while (open.length > 0) {
    open.sort((a, b) => a.turns - b.turns || a.steps - b.steps);
    const current = open.shift()!;
    if (best.get(hexKey(current.hex)) !== current) continue;
    if (sameHex(current.hex, to)) {
      found = current;
      break;
    }
    for (const next of neighbors(current.hex)) {
      if (!inBounds(next, map.cols, map.rows)) continue;
      if (options.allowed && !options.allowed(next)) continue;
      let { turns, steps } = current;
      if (nebula.has(hexKey(next))) {
        turns += steps > 0 ? 2 : 1;
        steps = 0;
      } else if (steps >= options.speed) {
        turns += 1;
        steps = 1;
      } else {
        steps += 1;
      }
      const node: Node = { hex: next, turns, steps, prev: current };
      const known = best.get(hexKey(next));
      if (!known || ahead(node, known)) {
        best.set(hexKey(next), node);
        open.push(node);
      }
    }
  }
  if (!found) return null;
  const path: Hex[] = [];
  for (let n: Node | null = found; n && n.prev; n = n.prev) path.unshift(n.hex);
  return path;
};

export const planRoute = (
  map: GalaxyMap,
  from: Hex,
  stops: readonly Hex[],
  options: RouteOptions,
): Hex[] | null => {
  const route: Hex[] = [];
  let at = from;
  for (const stop of stops) {
    const leg = planLeg(map, at, stop, options);
    if (!leg) return null;
    route.push(...leg);
    at = stop;
  }
  return route;
};

export const stepsThisTurn = (
  route: readonly Hex[],
  speed: number,
  nebula: Set<string>,
): number => {
  let steps = 0;
  for (const hex of route) {
    const entersNebula = nebula.has(hexKey(hex));
    if (entersNebula && steps > 0) break;
    steps++;
    if (entersNebula || steps >= speed) break;
  }
  return steps;
};
