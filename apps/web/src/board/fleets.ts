import {
  type FleetSighting,
  type FleetView,
  type GameView,
  type Hex,
  hexKey,
  type ShipType,
} from '@driftward/rules';
import { Container, Graphics, Sprite, type Texture } from 'pixi.js';
import { centre, SIZE } from '../hexmath';
import { face } from './counters';
import { dashedPoly, label, shapePoints } from './draw';
import type { Layer } from './layer';
import { CHIT_INK, fade, INK, playerColour, playerShape } from './palette';

const MARKER = 4;
const STACK = 9;
const IDLE = 0xffb74d;
const CHIT = 12;
const CHIT_GAP = 3;
const DEPTH = 1.6;
const INK_NUMBER = Number.parseInt(CHIT_INK.slice(1), 16);

export type Icons = Readonly<Record<ShipType, Texture>>;

const ring = (x: number, y: number, r: number): number[] =>
  Array.from({ length: 16 }, (_, i) => {
    const a = (i / 16) * Math.PI * 2;
    return [x + r * Math.cos(a), y + r * Math.sin(a)];
  }).flat();

const box = (x: number, y: number, half: number): number[] => [
  x - half,
  y - half,
  x + half,
  y - half,
  x + half,
  y + half,
  x - half,
  y + half,
];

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

const groups = <T extends { hex: Hex; owner: number }>(items: readonly T[]) => {
  const byHex = new Map<string, T[][]>();
  for (const item of items) {
    const key = hexKey(item.hex);
    const owners = byHex.get(key) ?? [];
    const stack = owners.find((s) => s[0]!.owner === item.owner);
    if (stack) stack.push(item);
    else owners.push([item]);
    byHex.set(key, owners);
  }
  return [...byHex.values()];
};

const drawChit = (
  g: Graphics,
  art: Container,
  labels: Container,
  fleet: { ships: FleetView['ships']; size: FleetView['size']; owner: number },
  x: number,
  y: number,
  depth: number,
  icons: Icons,
) => {
  const colour = playerColour(fleet.owner);
  const half = CHIT / 2;
  for (let k = Math.min(depth, 3) - 1; k >= 1; k--) {
    g.roundRect(x - half + k * DEPTH, y - half + k * DEPTH, CHIT, CHIT, 1.6)
      .fill({ color: fade(colour, 0.35) })
      .stroke({ width: 0.4, color: INK.bg });
  }
  g.roundRect(x - half + 0.9, y - half + 0.9, CHIT, CHIT, 1.6).fill({ color: 0x000000 });
  const shown = face(fleet);
  if (shown.kind === 'down') {
    g.roundRect(x - half, y - half, CHIT, CHIT, 1.6)
      .fill({ color: fade(colour, 0.45) })
      .stroke({ width: 0.5, color: INK.bg });
    g.poly(shapePoints(playerShape(fleet.owner), x, y - 1.5, 2.2)).fill({ color: colour });
    labels.addChild(label(shown.band, INK_NUMBER, x, y + 1.2, 4));
  } else {
    g.roundRect(x - half, y - half, CHIT, CHIT, 1.6)
      .fill({ color: colour })
      .stroke({ width: 0.5, color: INK.bg });
    const icon = new Sprite(icons[shown.icon]);
    icon.width = icon.height = CHIT * 0.7;
    icon.position.set(x - half + 0.6, y - half + 0.6);
    art.addChild(icon);
    labels.addChild(label(String(shown.count), INK_NUMBER, x + half - 2.2, y + half - 0.3, 4, 1));
  }
  if (depth > 1) labels.addChild(label(`×${depth}`, INK.label, x, y - half - 4.6, 3.6));
};

const chitStacks = (
  view: GameView,
  selected: string | null,
  idle: readonly string[],
  icons: Icons,
): Layer => {
  const node = new Container();
  const chits = new Graphics();
  const art = new Container();
  const labels = new Container();
  const marks = new Graphics();
  const pulse = new Graphics();

  for (const owners of groups(view.fleets)) {
    owners.forEach((stack, i) => {
      const c = centre(stack[0]!.hex);
      const x = c.x + SIZE * 0.62;
      const y = c.y + i * (CHIT + CHIT_GAP + 3);
      const top = stack.find((f) => f.id === selected) ?? stack[0]!;
      drawChit(chits, art, labels, top, x, y, stack.length, icons);
      if (stack.some((f) => idle.includes(f.id))) {
        dashedPoly(marks, box(x, y, CHIT / 2 + 1.8), 1.6, 1.2);
        marks.stroke({ width: 0.9, color: IDLE });
      }
      if (stack.some((f) => f.id === selected)) {
        pulse.roundRect(x - CHIT / 2 - 1.4, y - CHIT / 2 - 1.4, CHIT + 2.8, CHIT + 2.8, 2.4);
        pulse.stroke({ width: 1, color: 0xffffff });
      }
    });
  }

  const ghosts = new Graphics();
  for (const owners of groups(view.ghosts)) {
    owners.forEach((stack: FleetSighting[], i) => {
      const g = stack[0]!;
      const c = centre(g.hex);
      const x = c.x - SIZE * 0.62;
      const y = c.y + i * (CHIT + CHIT_GAP + 3);
      const colour = fade(playerColour(g.owner), 0.5);
      dashedPoly(ghosts, box(x, y, CHIT / 2), 1.6, 1.2);
      ghosts.stroke({ width: 0.8, color: colour });
      const shown = face(g);
      labels.addChild(
        label(shown.kind === 'up' ? String(shown.count) : shown.band, colour, x, y - 2, 4.4),
      );
      labels.addChild(label(`T${g.turn}`, INK.stale, x, y + CHIT / 2 + 0.6, 3.6));
    });
  }

  node.addChild(ghosts, chits, art, marks, pulse, labels);
  return {
    node,
    tick: (t) => {
      pulse.alpha = 0.45 + 0.55 * (0.5 + 0.5 * Math.sin(t * 3));
    },
  };
};

const markers = (view: GameView, selected: string | null, idle: readonly string[]): Layer => {
  const node = new Container();
  const shapes = new Graphics();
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
      shapes.poly(shapePoints(playerShape(f.owner), x, y, MARKER)).fill({ color: colour });
      shapes.stroke({ width: 0.8, color: INK.bg });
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

  node.addChild(ghosts, waiting, shapes, pulse, labels);
  return {
    node,
    tick: (t) => {
      pulse.alpha = 0.45 + 0.55 * (0.5 + 0.5 * Math.sin(t * 3));
    },
  };
};

export const fleets = (
  view: GameView,
  selected: string | null,
  idle: readonly string[],
  icons: Icons | null,
): Layer => (icons ? chitStacks(view, selected, idle, icons) : markers(view, selected, idle));
