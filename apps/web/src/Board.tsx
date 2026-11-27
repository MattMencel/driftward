import { useEffect, useRef } from 'react';
import { Application, Container, Graphics } from 'pixi.js';
import { rectangle, type Hex } from '@driftward/rules';

const SIZE = 22;
const SQRT3 = Math.sqrt(3);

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

export const Board = ({ cols, rows }: { cols: number; rows: number }) => {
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
      const world = new Container();
      const grid = new Graphics();
      for (const h of rectangle(cols, rows)) grid.poly(corners(h));
      grid.stroke({ width: 1, color: 0x2a3550 });
      world.addChild(grid);
      world.position.set(SIZE * 2, SIZE * 1.5);
      app.stage.addChild(world);
    })();
    return () => {
      destroyed = true;
      if (ready) app.destroy(true, { children: true });
    };
  }, [cols, rows]);

  return <div className="board" ref={host} />;
};
