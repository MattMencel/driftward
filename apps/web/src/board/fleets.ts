import { type FleetView, type GameView, type Hex, hexKey } from '@driftward/rules';
import { Container, Graphics } from 'pixi.js';
import { centre, SIZE } from '../hexmath';
import { dashedPoly, label, shapePoints } from './draw';
import type { Layer } from './layer';
import { fade, INK, playerColour, playerShape } from './palette';

const MARKER = 4;
const STACK = 9;
const IDLE = 0xffb74d;

const ring = (x: number, y: number, r: number): number[] =>
  Array.from({ length: 16 }, (_, i) => {
    const a = (i / 16) * Math.PI * 2;
    return [x + r * Math.cos(a), y + r * Math.sin(a)];
  }).flat();

export const routeLine = (
  view: GameView,
  selected: string | null,
  route: readonly Hex[],
): Layer => {
  const node = new Graphics();
  const fleet = view.fleets.find((f) => f.id === selected);
  if (!fleet || route.length === 0) return { node };
  const start = centre(fleet.hex);
  node.moveTo(start.x, start.y);
  for (const h of route) {
    const p = centre(h);
    node.lineTo(p.x, p.y);
  }
  node.stroke({ width: 1.4, color: playerColour(fleet.owner), alpha: 0.85 });
  const end = centre(route[route.length - 1]!);
  node.circle(end.x, end.y, 2.4).fill({ color: playerColour(fleet.owner) });
  return { node };
};

export const fleets = (view: GameView, selected: string | null, idle: readonly string[]): Layer => {
  const node = new Container();
  const markers = new Graphics();
  const ghosts = new Graphics();
  const labels = new Container();
  const pulse = new Graphics();
  const waiting = new Graphics();

  for (const g of view.ghosts) {
    const c = centre(g.hex);
    const x = c.x - SIZE * 0.62;
    const y = c.y - SIZE * 0.3;
    dashedPoly(ghosts, shapePoints(playerShape(g.owner), x, y, MARKER), 1.6, 1.4);
    ghosts.stroke({ width: 0.9, color: fade(playerColour(g.owner), 0.5) });
    labels.addChild(label(`T${g.turn}`, INK.stale, x, y + MARKER + 1.5, 5));
  }

  const byHex = new Map<string, FleetView[]>();
  for (const f of view.fleets) byHex.set(hexKey(f.hex), [...(byHex.get(hexKey(f.hex)) ?? []), f]);
  for (const group of byHex.values()) {
    group.forEach((f, i) => {
      const c = centre(f.hex);
      const x = c.x + SIZE * 0.62;
      const y = c.y - SIZE * 0.3 + i * STACK;
      const colour = playerColour(f.owner);
      markers.poly(shapePoints(playerShape(f.owner), x, y, MARKER)).fill({ color: colour });
      markers.stroke({ width: 0.8, color: INK.bg });
      if (idle.includes(f.id)) {
        dashedPoly(waiting, ring(x, y, MARKER + 2.5), 1.4, 1.2);
        waiting.stroke({ width: 1, color: IDLE });
      }
      if (f.id === selected) pulse.circle(x, y, MARKER + 3).stroke({ width: 1.2, color: 0xffffff });
      const count = f.ships
        ? String(f.ships.length)
        : { small: 'S', medium: 'M', large: 'L' }[f.size];
      labels.addChild(label(count, 0xffffff, x + MARKER + 3, y, 5.5, 0.5));
    });
  }

  node.addChild(ghosts, waiting, markers, pulse, labels);
  return {
    node,
    tick: (t) => {
      pulse.alpha = 0.45 + 0.55 * (0.5 + 0.5 * Math.sin(t * 3));
    },
  };
};
