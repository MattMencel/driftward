import { createRng, type GalaxyMap, rectangle } from '@driftward/rules';
import { Container, Graphics, Sprite } from 'pixi.js';
import { centre, SIZE } from '../hexmath';
import { boundary, GLOW_RADIUS, glowTexture } from './draw';
import type { Layer } from './layer';
import { INK } from './palette';

export interface Bounds {
  readonly x: number;
  readonly y: number;
  readonly width: number;
  readonly height: number;
}

export const mapBounds = (map: GalaxyMap): Bounds => {
  const xs: number[] = [];
  const ys: number[] = [];
  for (const h of rectangle(map.cols, map.rows)) {
    const c = centre(h);
    xs.push(c.x);
    ys.push(c.y);
  }
  const x = Math.min(...xs) - SIZE;
  const y = Math.min(...ys) - SIZE;
  return { x, y, width: Math.max(...xs) + SIZE - x, height: Math.max(...ys) + SIZE - y };
};

const STAR_LAYERS = [
  { count: 520, size: 0.35, alpha: 0.35 },
  { count: 180, size: 0.6, alpha: 0.55 },
  { count: 50, size: 0.9, alpha: 0.85 },
];

const TWINKLE_GROUPS = 5;

const starfield = (map: GalaxyMap, bounds: Bounds): Layer => {
  const rng = createRng(map.seed ^ 0x5eed5);
  const node = new Container();
  const bleed = SIZE * 4;
  const place = () => ({
    x: bounds.x - bleed + rng.next() * (bounds.width + bleed * 2),
    y: bounds.y - bleed + rng.next() * (bounds.height + bleed * 2),
  });
  for (const layer of STAR_LAYERS.slice(0, 2)) {
    const g = new Graphics();
    for (let i = 0; i < layer.count; i++) {
      const p = place();
      g.circle(p.x, p.y, layer.size * (0.6 + rng.next() * 0.8));
    }
    g.fill({ color: 0xdde6ff, alpha: layer.alpha });
    node.addChild(g);
  }
  const bright = STAR_LAYERS[2]!;
  const groups = Array.from({ length: TWINKLE_GROUPS }, () => new Graphics());
  for (let i = 0; i < bright.count; i++) {
    const p = place();
    groups[i % TWINKLE_GROUPS]!.circle(p.x, p.y, bright.size * (0.7 + rng.next() * 0.6));
  }
  for (const g of groups) node.addChild(g.fill({ color: 0xf2f5ff, alpha: bright.alpha }));
  return {
    node,
    tick: (t) =>
      groups.forEach((g, i) => {
        g.alpha = 0.55 + 0.45 * Math.sin(t * (0.6 + i * 0.17) + i * 1.9);
      }),
  };
};

const nebulae = (map: GalaxyMap): Layer => {
  const rng = createRng(map.seed ^ 0x4eb);
  const node = new Container();
  const drifts = [new Container(), new Container()];
  const texture = glowTexture();
  for (const region of map.nebulae) {
    for (const h of region) {
      const c = centre(h);
      for (let i = 0; i < 4; i++) {
        const puff = new Sprite(texture);
        puff.anchor.set(0.5);
        puff.position.set(c.x + (rng.next() - 0.5) * SIZE, c.y + (rng.next() - 0.5) * SIZE);
        puff.scale.set((SIZE * (1.1 + rng.next() * 0.9)) / GLOW_RADIUS);
        puff.tint = INK.nebula[rng.int(INK.nebula.length)]!;
        puff.alpha = 0.16 + rng.next() * 0.12;
        drifts[i % 2]!.addChild(puff);
      }
    }
  }
  const edges = new Graphics();
  for (const region of map.nebulae) {
    for (const [x0, y0, x1, y1] of boundary(region)) edges.moveTo(x0, y0).lineTo(x1, y1);
  }
  edges.stroke({ width: 1, color: INK.nebulaEdge, alpha: 0.7 });
  node.addChild(...drifts, edges);
  return {
    node,
    tick: (t) => {
      drifts[0]!.position.set(Math.sin(t * 0.07) * 2.5, Math.cos(t * 0.05) * 1.5);
      drifts[1]!.position.set(-Math.sin(t * 0.06) * 2, -Math.cos(t * 0.08) * 2);
    },
  };
};

export const backdrop = (map: GalaxyMap): Layer => {
  const node = new Container();
  const layers = [starfield(map, mapBounds(map)), nebulae(map)];
  node.addChild(...layers.map((l) => l.node));
  return {
    node,
    tick: (t) => {
      for (const l of layers) l.tick?.(t);
    },
  };
};
