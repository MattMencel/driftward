import { useEffect, useRef, useState } from 'react';
import { Application, Container, Graphics, Text } from 'pixi.js';
import {
  rectangle,
  systemPlanets,
  type DeckState,
  type GalaxyMap,
  type Habitability,
  type Hex,
  type Spectral,
} from '@driftward/rules';

const SIZE = 18;
const SQRT3 = Math.sqrt(3);

const SPECTRAL_COLOUR: Record<Spectral, number> = {
  B: 0x8fb4ff,
  A: 0xf2f5ff,
  G: 0xffe27a,
  K: 0xffad5c,
  M: 0xff6b5c,
};

const HABITABILITY_CODE: Record<Habitability, string> = {
  prime: 'P',
  marginal: 'M',
  hostile: 'H',
  barren: 'B',
};

const PLAYER_COLOUR = [0x4fc3f7, 0xef5350, 0x66bb6a, 0xffca28];

const centre = (h: Hex) => ({ x: SIZE * SQRT3 * (h.q + h.r / 2), y: SIZE * 1.5 * h.r });

const corners = (h: Hex): number[] => {
  const c = centre(h);
  const points: number[] = [];
  for (let i = 0; i < 6; i++) {
    const angle = (Math.PI / 180) * (60 * i - 30);
    points.push(c.x + SIZE * Math.cos(angle), c.y + SIZE * Math.sin(angle));
  }
  return points;
};

const label = (text: string, fill: number, x: number, y: number): Text => {
  const t = new Text({ text, style: { fill, fontSize: 9, fontFamily: 'system-ui, sans-serif' } });
  t.anchor.set(0.5, 0);
  t.position.set(x, y);
  return t;
};

const draw = (map: GalaxyMap, decks: DeckState, onExplore: (id: string) => void): Container => {
  const world = new Container();

  const nebulae = new Graphics();
  for (const h of map.nebulae.flat()) nebulae.poly(corners(h));
  nebulae.fill({ color: 0x6a3d9a, alpha: 0.35 });
  world.addChild(nebulae);

  const grid = new Graphics();
  for (const h of rectangle(map.cols, map.rows)) grid.poly(corners(h));
  grid.stroke({ width: 1, color: 0x1e2740 });
  world.addChild(grid);

  const entries = new Graphics();
  map.entries.forEach((h, i) => {
    entries.poly(corners(h)).stroke({ width: 3, color: PLAYER_COLOUR[i] ?? 0xffffff });
  });
  world.addChild(entries);

  for (const s of map.stars) {
    const c = centre(s.hex);
    const colour = SPECTRAL_COLOUR[s.spectral];
    const planets = systemPlanets(decks, s.id);
    const star = new Container();
    const g = new Graphics();
    g.poly(corners(s.hex)).fill({ color: 0x000000, alpha: 0.001 });
    if (planets) g.poly(corners(s.hex)).stroke({ width: 1.5, color: colour, alpha: 0.6 });
    g.circle(c.x, c.y, SIZE * 0.55).fill({ color: colour, alpha: 0.18 });
    g.circle(c.x, c.y, SIZE * 0.28).fill({ color: colour });
    star.addChild(g, label(s.name, 0x9aa7c2, c.x, c.y + SIZE * 0.45));
    if (planets) {
      const text =
        planets.length === 0
          ? 'empty'
          : planets.map((p) => `${HABITABILITY_CODE[p.habitability]}${p.cap}${p.rich ? '★' : ''}`).join(' ');
      star.addChild(label(text, 0xe6edf7, c.x, c.y + SIZE * 0.95));
    } else {
      star.eventMode = 'static';
      star.cursor = 'pointer';
      star.on('pointertap', () => onExplore(s.id));
    }
    world.addChild(star);
  }

  return world;
};

export const Board = ({
  map,
  decks,
  onExplore,
}: {
  map: GalaxyMap;
  decks: DeckState;
  onExplore: (id: string) => void;
}) => {
  const host = useRef<HTMLDivElement>(null);
  const [app, setApp] = useState<Application | null>(null);

  useEffect(() => {
    let destroyed = false;
    let ready = false;
    const pixi = new Application();
    (async () => {
      await pixi.init({
        resizeTo: host.current!,
        background: '#05070d',
        antialias: true,
        autoDensity: true,
        resolution: window.devicePixelRatio,
      });
      ready = true;
      if (destroyed) {
        pixi.destroy(true);
        return;
      }
      host.current!.appendChild(pixi.canvas);
      setApp(pixi);
    })();
    return () => {
      destroyed = true;
      setApp(null);
      if (ready) pixi.destroy(true, { children: true });
    };
  }, []);

  useEffect(() => {
    if (!app) return;
    const world = draw(map, decks, onExplore);
    app.stage.addChild(world);
    const fit = () => {
      world.scale.set(1);
      const bounds = world.getLocalBounds();
      const pad = 16;
      const scale = Math.min(
        (app.screen.width - pad * 2) / bounds.width,
        (app.screen.height - pad * 2) / bounds.height,
      );
      world.scale.set(scale);
      world.position.set(pad - bounds.x * scale, pad - bounds.y * scale);
    };
    fit();
    app.renderer.on('resize', fit);
    return () => {
      app.renderer.off('resize', fit);
      world.destroy({ children: true });
    };
  }, [app, map, decks, onExplore]);

  return <div className="board" ref={host} />;
};
