import {
  type GameView,
  type Habitability,
  type Hex,
  hexKey,
  rectangle,
  type Spectral,
} from '@driftward/rules';
import { Application, Container, Graphics, Text } from 'pixi.js';
import { useEffect, useRef, useState } from 'react';
import { centre, corners, PLAYER_COLOUR, pixelToHex, SIZE } from './hexmath';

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

export interface BoardProps {
  view: GameView;
  selectedFleet: string | null;
  route: readonly Hex[];
  supply: readonly Hex[];
  onHex: (hex: Hex) => void;
}

const label = (text: string, fill: number, x: number, y: number, size = 9): Text => {
  const t = new Text({
    text,
    style: { fill, fontSize: size, fontFamily: 'system-ui, sans-serif' },
  });
  t.anchor.set(0.5, 0);
  t.position.set(x, y);
  return t;
};

const draw = ({ view, selectedFleet, route, supply }: Omit<BoardProps, 'onHex'>): Container => {
  const world = new Container();

  const supplyLayer = new Graphics();
  for (const h of supply) supplyLayer.poly(corners(h));
  if (supply.length > 0) supplyLayer.fill({ color: 0x2e7d32, alpha: 0.12 });
  world.addChild(supplyLayer);

  const nebulae = new Graphics();
  for (const h of view.map.nebulae.flat()) nebulae.poly(corners(h));
  nebulae.fill({ color: 0x6a3d9a, alpha: 0.35 });
  world.addChild(nebulae);

  const grid = new Graphics();
  for (const h of rectangle(view.map.cols, view.map.rows)) grid.poly(corners(h));
  grid.stroke({ width: 1, color: 0x1e2740 });
  world.addChild(grid);

  const entries = new Graphics();
  for (const p of view.players)
    entries.poly(corners(p.entry)).stroke({ width: 3, color: PLAYER_COLOUR[p.id] ?? 0xffffff });
  world.addChild(entries);

  const stars = new Graphics();
  const labels = new Container();
  for (const s of view.map.stars) {
    const c = centre(s.hex);
    const colour = SPECTRAL_COLOUR[s.spectral];
    const planets = view.systems[s.id];
    stars.circle(c.x, c.y, SIZE * 0.55).fill({ color: colour, alpha: 0.18 });
    stars.circle(c.x, c.y, SIZE * 0.28).fill({ color: colour });
    for (const colony of view.colonies.filter((col) => col.star === s.id)) {
      stars.circle(c.x, c.y, SIZE * 0.45).stroke({
        width: 2,
        color: PLAYER_COLOUR[colony.controller] ?? 0xffffff,
        alpha: colony.lastSeen < view.turn ? 0.4 : 1,
      });
    }
    for (const p of view.presence.filter((pr) => pr.star === s.id)) {
      stars.circle(c.x, c.y, SIZE * 0.62).stroke({
        width: 1.5,
        color: PLAYER_COLOUR[p.owner] ?? 0xffffff,
        alpha: p.lastSeen < view.turn ? 0.35 : 0.8,
      });
    }
    labels.addChild(label(s.name, planets ? 0xc7d2e6 : 0x6f7c96, c.x, c.y + SIZE * 0.45));
    if (planets) {
      const text =
        planets.length === 0
          ? 'empty'
          : planets
              .map((p) => `${HABITABILITY_CODE[p.habitability]}${p.cap}${p.rich ? '★' : ''}`)
              .join(' ');
      labels.addChild(label(text, 0xe6edf7, c.x, c.y + SIZE * 0.95, 8));
    } else if (view.sensed[s.id] !== undefined) {
      const n = view.sensed[s.id]!;
      labels.addChild(
        label(
          n === 0 ? 'no planets' : `${n} planet${n === 1 ? '' : 's'}?`,
          0x8fa3c4,
          c.x,
          c.y + SIZE * 0.95,
          8,
        ),
      );
    }
  }
  world.addChild(stars, labels);

  if (route.length > 0) {
    const fleet = view.fleets.find((f) => f.id === selectedFleet);
    if (fleet) {
      const line = new Graphics();
      const start = centre(fleet.hex);
      line.moveTo(start.x, start.y);
      for (const h of route) {
        const p = centre(h);
        line.lineTo(p.x, p.y);
      }
      line.stroke({ width: 2, color: PLAYER_COLOUR[fleet.owner] ?? 0xffffff, alpha: 0.8 });
      world.addChild(line);
    }
  }

  const ghosts = new Graphics();
  const ghostLabels = new Container();
  for (const g of view.ghosts) {
    const c = centre(g.hex);
    const x = c.x - SIZE * 0.5;
    const y = c.y - SIZE * 0.55;
    ghosts
      .poly([x, y - 6, x + 6, y + 5, x - 6, y + 5])
      .stroke({ width: 1.5, color: PLAYER_COLOUR[g.owner] ?? 0xffffff, alpha: 0.6 });
    ghostLabels.addChild(label(`T${g.turn}`, 0x8fa3c4, x, y + 6, 7));
  }
  world.addChild(ghosts, ghostLabels);

  const byHex = new Map<string, typeof view.fleets>();
  for (const f of view.fleets) byHex.set(hexKey(f.hex), [...(byHex.get(hexKey(f.hex)) ?? []), f]);
  const fleets = new Graphics();
  const counts = new Container();
  for (const group of byHex.values()) {
    group.forEach((f, i) => {
      const c = centre(f.hex);
      const x = c.x + SIZE * 0.5 - i * 7;
      const y = c.y - SIZE * 0.55;
      const colour = PLAYER_COLOUR[f.owner] ?? 0xffffff;
      fleets.poly([x, y - 6, x + 6, y + 5, x - 6, y + 5]).fill({ color: colour });
      if (f.id === selectedFleet) fleets.circle(x, y, 10).stroke({ width: 2, color: 0xffffff });
      const count = f.ships
        ? String(f.ships.length)
        : { small: 'S', medium: 'M', large: 'L' }[f.size];
      counts.addChild(label(count, 0xffffff, x + 9, y - 6, 8));
    });
  }
  world.addChild(fleets, counts);

  return world;
};

export const Board = (props: BoardProps) => {
  const host = useRef<HTMLDivElement>(null);
  const [app, setApp] = useState<Application | null>(null);
  const onHex = useRef(props.onHex);
  onHex.current = props.onHex;
  const { view, selectedFleet, route, supply } = props;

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
    const world = draw({ view, selectedFleet, route, supply });
    app.stage.addChild(world);
    app.stage.eventMode = 'static';
    app.stage.hitArea = app.screen;
    const tap = (e: { global: { x: number; y: number } }) => {
      const local = world.toLocal(e.global);
      onHex.current(pixelToHex(local.x, local.y));
    };
    app.stage.on('pointertap', tap);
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
      if (!app.renderer) return;
      app.stage.off('pointertap', tap);
      app.renderer.off('resize', fit);
      world.destroy({ children: true });
    };
  }, [app, view, selectedFleet, route, supply]);

  return <div className="board" ref={host} />;
};
