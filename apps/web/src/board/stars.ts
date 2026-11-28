import type { ColonyView, GameView, Presence, Star } from '@driftward/rules';
import { Container, Graphics, Sprite } from 'pixi.js';
import { centre, SIZE } from '../hexmath';
import { dashedArc, GLOW_RADIUS, glowTexture, label } from './draw';
import type { Layer } from './layer';
import {
  fade,
  HABITABILITY_COLOUR,
  INK,
  playerColour,
  SPECTRAL_COLOUR,
  SPECTRAL_SCALE,
} from './palette';

const RING = SIZE * 0.42;
const PIP_Y = -SIZE * 0.66;
const PIP_GAP = 7;

const pipRadius = (cap: number) => 1.2 + Math.sqrt(Math.min(cap, 80) / 80) * 2.4;

const drawStar = (g: Graphics, glows: Container, star: Star, explored: boolean) => {
  const c = centre(star.hex);
  const colour = SPECTRAL_COLOUR[star.spectral];
  const r = SIZE * 0.24 * SPECTRAL_SCALE[star.spectral];
  const halo = new Sprite(glowTexture());
  halo.anchor.set(0.5);
  halo.position.set(c.x, c.y);
  halo.scale.set((r * (explored ? 3.6 : 3)) / GLOW_RADIUS);
  halo.tint = colour;
  halo.alpha = explored ? 0.6 : 0.4;
  glows.addChild(halo);
  if (explored) g.circle(c.x, c.y, r).fill({ color: colour });
  else g.circle(c.x, c.y, r).stroke({ width: 1.3, color: colour });
};

const drawPips = (g: Graphics, view: GameView, star: Star) => {
  const c = centre(star.hex);
  const planets = view.systems[star.id];
  const sensed = view.sensed[star.id];
  const count = planets?.length ?? sensed ?? 0;
  const x0 = c.x - ((count - 1) * PIP_GAP) / 2;
  for (let i = 0; i < count; i++) {
    const x = x0 + i * PIP_GAP;
    const y = c.y + PIP_Y;
    const planet = planets?.[i];
    if (!planet) {
      g.circle(x, y, 1.6).stroke({ width: 0.6, color: INK.stale, alpha: 0.8 });
      continue;
    }
    const r = pipRadius(planet.cap);
    const colour = HABITABILITY_COLOUR[planet.habitability];
    if (planet.habitability === 'barren') g.circle(x, y, r).stroke({ width: 0.7, color: 0x8090ad });
    else g.circle(x, y, r).fill({ color: colour });
    if (planet.rich) g.circle(x, y, r + 1.3).stroke({ width: 0.6, color: 0xffe27a });
  }
};

const drawDefences = (g: Graphics, x: number, y: number, colony: ColonyView, colour: number) => {
  const { batteries } = colony;
  if (batteries) {
    const ticks = [
      ...Array<number>(batteries.defense).fill(3),
      ...Array<number>(batteries.heavy).fill(5),
    ];
    ticks.forEach((length, i) => {
      const side = i % 2 === 0 ? 0 : Math.PI;
      const a = side + (i % 2 === 0 ? 1 : -1) * Math.floor(i / 2) * 0.32;
      g.moveTo(x + RING * Math.cos(a), y + RING * Math.sin(a)).lineTo(
        x + (RING + length) * Math.cos(a),
        y + (RING + length) * Math.sin(a),
      );
    });
    for (let i = 0; i < batteries.fortress; i++) g.circle(x, y, RING + 2.2 + i * 1.8);
    g.stroke({ width: 1.4, color: colour });
  }
  if (colony.shield) {
    g.arc(x, y, RING + 6, Math.PI * 1.1, Math.PI * 1.9).stroke({
      width: 0.9,
      color: colour,
      alpha: 0.6,
    });
  }
};

const drawColony = (g: Graphics, star: Star, colony: ColonyView, turn: number) => {
  const c = centre(star.hex);
  const stale = colony.lastSeen < turn;
  const colour = stale
    ? fade(playerColour(colony.controller), 0.55)
    : playerColour(colony.controller);
  if (stale) dashedArc(g, c.x, c.y, RING).stroke({ width: 1.4, color: colour });
  else g.circle(c.x, c.y, RING).stroke({ width: 1.6, color: colour });
  drawDefences(g, c.x, c.y, colony, colour);
};

const drawPresence = (g: Graphics, star: Star, presence: Presence, turn: number) => {
  const c = centre(star.hex);
  const stale = presence.lastSeen < turn;
  const colour = stale ? fade(playerColour(presence.owner), 0.55) : playerColour(presence.owner);
  if (stale)
    dashedArc(g, c.x, c.y, RING + 3, 0, Math.PI * 2, 2, 2.5).stroke({ width: 1, color: colour });
  else g.circle(c.x, c.y, RING + 3).stroke({ width: 1, color: colour, alpha: 0.85 });
};

export const stars = (view: GameView): Layer => {
  const node = new Container();
  const glows = new Container();
  const bodies = new Graphics();
  const marks = new Graphics();
  const labels = new Container();
  const explored = new Set(view.explored);
  for (const s of view.map.stars) {
    const c = centre(s.hex);
    drawStar(bodies, glows, s, explored.has(s.id));
    drawPips(marks, view, s);
    for (const colony of view.colonies.filter((col) => col.star === s.id)) {
      drawColony(marks, s, colony, view.turn);
      if (colony.lastSeen < view.turn) {
        labels.addChild(label(`T${colony.lastSeen}`, INK.stale, c.x + RING + 2, c.y - 2, 5, 0.5));
      }
    }
    for (const p of view.presence.filter((pr) => pr.star === s.id)) {
      drawPresence(marks, s, p, view.turn);
      if (p.lastSeen < view.turn) {
        labels.addChild(label(`T${p.lastSeen}`, INK.stale, c.x + RING + 5, c.y - 2, 5, 0.5));
      }
    }
    labels.addChild(
      label(s.name, explored.has(s.id) ? INK.label : INK.labelDim, c.x, c.y + SIZE * 0.5, 7),
    );
  }
  node.addChild(glows, bodies, marks, labels);
  return { node };
};
