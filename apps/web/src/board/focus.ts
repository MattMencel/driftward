import { type GameView, starById } from '@driftward/rules';
import { Container, Graphics } from 'pixi.js';
import { corners } from '../hexmath';
import type { Layer } from './layer';

export const FOCUS_COLOUR = 0x4fc3f7;

export const focusRing = (view: GameView, star: string | null): Layer => {
  const node = new Container();
  if (!star) return { node };
  const points = corners(starById(view.map, star).hex);
  const halo = new Graphics().poly(points).stroke({ width: 5, color: FOCUS_COLOUR, alpha: 0.35 });
  const edge = new Graphics().poly(points).stroke({ width: 1.8, color: FOCUS_COLOUR });
  node.addChild(halo, edge);
  return {
    node,
    tick: (t) => {
      halo.alpha = 0.35 + 0.65 * (0.5 + 0.5 * Math.sin(t * 2.5));
    },
  };
};
