import { type GameView, type Hex, hexKey, rectangle } from '@driftward/rules';
import { Container, Graphics } from 'pixi.js';
import { centre, corners } from '../hexmath';
import { boundary } from './draw';
import type { Layer } from './layer';
import { INK, playerColour } from './palette';

export const grid = (view: GameView, route: readonly Hex[]): Layer => {
  const node = new Container();
  const base = new Graphics();
  for (const h of rectangle(view.map.cols, view.map.rows)) base.poly(corners(h));
  base.stroke({ width: 0.7, color: INK.grid });

  const lit = new Graphics();
  for (const h of route) lit.poly(corners(h));
  if (route.length > 0) lit.stroke({ width: 0.9, color: INK.gridLit });

  const entries = new Graphics();
  for (const p of view.players) {
    const colour = playerColour(p.id);
    const c = centre(p.entry);
    entries.poly(corners(p.entry)).stroke({ width: 1.5, color: colour, alpha: 0.9 });
    entries.circle(c.x, c.y, 2).fill({ color: colour, alpha: 0.9 });
  }
  node.addChild(base, lit, entries);
  return { node };
};

export const supplyContour = (view: GameView, supply: readonly Hex[], owner: number): Layer => {
  const node = new Graphics();
  const colour = playerColour(owner);
  const onMap = new Set(rectangle(view.map.cols, view.map.rows).map(hexKey));
  for (const [x0, y0, x1, y1] of boundary(supply, (h) => onMap.has(hexKey(h)))) {
    const length = Math.hypot(x1 - x0, y1 - y0);
    const dots = Math.max(2, Math.round(length / 3.2));
    for (let i = 0; i < dots; i++) {
      const t = (i + 0.5) / dots;
      node.circle(x0 + (x1 - x0) * t, y0 + (y1 - y0) * t, 0.55);
    }
  }
  node.fill({ color: colour, alpha: 0.75 });
  return { node };
};
