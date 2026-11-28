import type { BatteryType, ShipType } from '@driftward/rules';
import cruiser from './cruiser.svg';
import defense from './defense.svg';
import dreadnought from './dreadnought.svg';
import fortress from './fortress.svg';
import frigate from './frigate.svg';
import heavy from './heavy.svg';
import industry from './industry.svg';
import scout from './scout.svg';
import shield from './shield.svg';
import transport from './transport.svg';

export type IconName = ShipType | BatteryType | 'shield' | 'industry';

const ICONS: Record<IconName, string> = {
  scout,
  transport,
  frigate,
  cruiser,
  dreadnought,
  defense,
  heavy,
  fortress,
  shield,
  industry,
};

const TITLES: Record<IconName, string> = {
  scout: 'Scout',
  transport: 'Transport',
  frigate: 'Frigate',
  cruiser: 'Cruiser',
  dreadnought: 'Dreadnought',
  defense: 'Defense Battery',
  heavy: 'Heavy Battery',
  fortress: 'Fortress',
  shield: 'Planetary Shield',
  industry: 'Industry',
};

export const Icon = ({ name, colour }: { name: IconName; colour?: string }) => (
  <span
    className="icon"
    role="img"
    aria-label={TITLES[name]}
    title={TITLES[name]}
    style={{ maskImage: `url(${JSON.stringify(ICONS[name])})`, color: colour }}
  />
);

export const Counts = ({
  items,
  colour,
}: {
  items: readonly (readonly [IconName, number])[];
  colour?: string;
}) => (
  <span className="ships">
    {items
      .filter(([, n]) => n > 0)
      .map(([name, n]) => (
        <span key={name}>
          <Icon name={name} colour={colour} />
          <span className="num">{n}</span>
        </span>
      ))}
  </span>
);
