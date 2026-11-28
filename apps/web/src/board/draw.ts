import { type Hex, hexKey } from '@driftward/rules';
import { type Graphics, Text, Texture } from 'pixi.js';
import { corners } from '../hexmath';
import type { MarkerShape } from './palette';

let glow: Texture | null = null;

export const GLOW_RADIUS = 64;

export const LABEL_FONT = '"IBM Plex Sans Condensed", system-ui, sans-serif';

export const glowTexture = (): Texture => {
  if (glow) return glow;
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = GLOW_RADIUS * 2;
  const ctx = canvas.getContext('2d')!;
  const g = ctx.createRadialGradient(
    GLOW_RADIUS,
    GLOW_RADIUS,
    0,
    GLOW_RADIUS,
    GLOW_RADIUS,
    GLOW_RADIUS,
  );
  g.addColorStop(0, 'rgba(255,255,255,1)');
  g.addColorStop(0.25, 'rgba(255,255,255,0.45)');
  g.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  glow = Texture.from(canvas);
  return glow;
};

export const label = (text: string, fill: number, x: number, y: number, size = 7, anchorY = 0) => {
  const t = new Text({
    text,
    style: { fill, fontSize: size * 4, fontFamily: LABEL_FONT },
  });
  t.scale.set(0.25);
  t.anchor.set(0.5, anchorY);
  t.position.set(x, y);
  return t;
};

export const dashedArc = (
  g: Graphics,
  x: number,
  y: number,
  r: number,
  from = 0,
  to = Math.PI * 2,
  dash = 3,
  gap = 2.5,
) => {
  const step = (dash + gap) / r;
  const len = dash / r;
  for (let a = from; a < to; a += step) {
    const end = Math.min(a + len, to);
    g.moveTo(x + r * Math.cos(a), y + r * Math.sin(a)).arc(x, y, r, a, end);
  }
  return g;
};

export const dashedPoly = (g: Graphics, points: readonly number[], dash = 2.5, gap = 2) => {
  for (let i = 0; i < points.length; i += 2) {
    const x0 = points[i]!;
    const y0 = points[i + 1]!;
    const x1 = points[(i + 2) % points.length]!;
    const y1 = points[(i + 3) % points.length]!;
    const length = Math.hypot(x1 - x0, y1 - y0);
    for (let d = 0; d < length; d += dash + gap) {
      const e = Math.min(d + dash, length);
      g.moveTo(x0 + ((x1 - x0) * d) / length, y0 + ((y1 - y0) * d) / length).lineTo(
        x0 + ((x1 - x0) * e) / length,
        y0 + ((y1 - y0) * e) / length,
      );
    }
  }
  return g;
};

export const shapePoints = (shape: MarkerShape, x: number, y: number, r: number): number[] => {
  switch (shape) {
    case 'chevron':
      return [x, y - r, x + r, y + r * 0.85, x, y + r * 0.35, x - r, y + r * 0.85];
    case 'diamond':
      return [x, y - r * 1.15, x + r, y, x, y + r * 1.15, x - r, y];
    case 'square':
      return [
        x - r * 0.8,
        y - r * 0.8,
        x + r * 0.8,
        y - r * 0.8,
        x + r * 0.8,
        y + r * 0.8,
        x - r * 0.8,
        y + r * 0.8,
      ];
    case 'circle': {
      const points: number[] = [];
      for (let i = 0; i < 16; i++) {
        const a = (i / 16) * Math.PI * 2;
        points.push(x + r * 0.9 * Math.cos(a), y + r * 0.9 * Math.sin(a));
      }
      return points;
    }
  }
};

const NEIGHBOUR = [
  { q: 1, r: 0 },
  { q: 0, r: 1 },
  { q: -1, r: 1 },
  { q: -1, r: 0 },
  { q: 0, r: -1 },
  { q: 1, r: -1 },
];

export const boundary = (
  hexes: readonly Hex[],
  onMap: (hex: Hex) => boolean = () => true,
): [number, number, number, number][] => {
  const inside = new Set(hexes.map(hexKey));
  const edges: [number, number, number, number][] = [];
  for (const h of hexes) {
    const c = corners(h);
    NEIGHBOUR.forEach((n, i) => {
      const next = { q: h.q + n.q, r: h.r + n.r };
      if (inside.has(hexKey(next)) || !onMap(next)) return;
      const j = (i + 1) % 6;
      edges.push([c[i * 2]!, c[i * 2 + 1]!, c[j * 2]!, c[j * 2 + 1]!]);
    });
  }
  return edges;
};
