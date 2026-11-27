import { useEffect, useRef } from 'react';
import { Application, Container, Graphics, Text } from 'pixi.js';
import { rectangle, type GalaxyMap, type Hex, type Spectral } from '@driftward/rules';

const SIZE = 18;
const SQRT3 = Math.sqrt(3);

const SPECTRAL_COLOUR: Record<Spectral, number> = {
  B: 0x8fb4ff,
  A: 0xf2f5ff,
  G: 0xffe27a,
  K: 0xffad5c,
  M: 0xff6b5c,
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

const draw = (map: GalaxyMap): Container => {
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

  const stars = new Graphics();
  const labels = new Container();
  for (const s of map.stars) {
    const c = centre(s.hex);
    const colour = SPECTRAL_COLOUR[s.spectral];
    stars.circle(c.x, c.y, SIZE * 0.55).fill({ color: colour, alpha: 0.18 });
    stars.circle(c.x, c.y, SIZE * 0.28).fill({ color: colour });
    const label = new Text({
      text: s.name,
      style: { fill: 0x9aa7c2, fontSize: 9, fontFamily: 'system-ui, sans-serif' },
    });
    label.anchor.set(0.5, 0);
    label.position.set(c.x, c.y + SIZE * 0.45);
    labels.addChild(label);
  }
  world.addChild(stars, labels);

  return world;
};

export const Board = ({ map }: { map: GalaxyMap }) => {
  const host = useRef<HTMLDivElement>(null);

  useEffect(() => {
    let destroyed = false;
    let ready = false;
    const app = new Application();
    (async () => {
      await app.init({
        resizeTo: host.current!,
        background: '#05070d',
        antialias: true,
        autoDensity: true,
        resolution: window.devicePixelRatio,
      });
      ready = true;
      if (destroyed) {
        app.destroy(true);
        return;
      }
      host.current!.appendChild(app.canvas);
      const world = draw(map);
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
    })();
    return () => {
      destroyed = true;
      if (ready) app.destroy(true, { children: true });
    };
  }, [map]);

  return <div className="board" ref={host} />;
};
