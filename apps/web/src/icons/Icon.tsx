import type { BatteryType, ShipType } from '@driftward/rules';
import { CHIT_INK, PLAYER_CSS } from '../board/palette';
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

export type IconName = ShipType | BatteryType | 'shield' | 'industry' | 'freight';

export const ICONS: Record<IconName, string> = {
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
  freight: transport,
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
  freight: 'Industry Transport',
};

const LABELS: Record<IconName, string> = {
  scout: 'Scout',
  transport: 'Transpt',
  frigate: 'Frigate',
  cruiser: 'Cruiser',
  dreadnought: 'Dread',
  defense: 'Battery',
  heavy: 'Heavy',
  fortress: 'Fortress',
  shield: 'Shield',
  industry: 'Industry',
  freight: 'Freight',
};

export const Chit = ({ name, count, owner }: { name: IconName; count: number; owner: number }) => (
  <span
    className="chit"
    role="img"
    aria-label={`${count} ${TITLES[name]}`}
    title={TITLES[name]}
    style={{ background: PLAYER_CSS[owner], color: CHIT_INK }}
  >
    <span className="chit-art" style={{ maskImage: `url(${JSON.stringify(ICONS[name])})` }} />
    <span className="chit-count">{count}</span>
    <span className="chit-label">{LABELS[name]}</span>
  </span>
);

export const Chits = ({
  items,
  owner,
}: {
  items: readonly (readonly [IconName, number])[];
  owner: number;
}) => (
  <span className="chits">
    {items
      .filter(([, n]) => n > 0)
      .map(([name, n]) => (
        <Chit key={name} name={name} count={n} owner={owner} />
      ))}
  </span>
);
