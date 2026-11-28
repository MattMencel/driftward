import {
  type Cargo,
  carrying,
  type Fleet,
  type GameView,
  has,
  industryCap,
  type MergeOrder,
  type Order,
  type Star,
} from '@driftward/rules';
import { Stepper } from './controls';
import { setUnload, unloadingCount, unloadsOf } from './orderList';

const sameHex = (a: Fleet['hex'], b: Fleet['hex']) => a.q === b.q && a.r === b.r;

export const MergeControls = ({
  fleet,
  own,
  orders,
  setOrders,
}: {
  fleet: Fleet;
  own: readonly Fleet[];
  orders: Order[];
  setOrders: (orders: Order[]) => void;
}) => {
  const others = own.filter((f) => f.id !== fleet.id && sameHex(f.hex, fleet.hex));
  if (others.length === 0) return null;
  const merge = orders.find((o): o is MergeOrder => o.type === 'merge' && o.fleets[0] === fleet.id);
  const joined = merge?.fleets.slice(1) ?? [];
  const toggle = (id: string) => {
    const next = joined.includes(id) ? joined.filter((j) => j !== id) : [...joined, id];
    const rest = orders.filter((o) => o !== merge);
    setOrders(next.length > 0 ? [...rest, { type: 'merge', fleets: [fleet.id, ...next] }] : rest);
  };
  return others.map((f) => (
    <button
      type="button"
      key={f.id}
      className={joined.includes(f.id) ? 'on' : ''}
      aria-pressed={joined.includes(f.id)}
      title={`Merge ${f.id} into ${fleet.id}`}
      onClick={() => toggle(f.id)}
    >
      Merge {f.id}
    </button>
  ));
};

type CargoProps = {
  view: GameView;
  fleet: Fleet;
  star: Star;
  orders: Order[];
  setOrders: (orders: Order[]) => void;
};

const amountFor = (
  orders: readonly Order[],
  fleet: string,
  cargo: Cargo,
  star: string,
  planet: number,
) =>
  unloadsOf(orders, fleet, cargo).find((o) => o.target.star === star && o.target.planet === planet)
    ?.count ?? 0;

export const ColonistUnload = ({ view, fleet, star, orders, setOrders }: CargoProps) => {
  const loaded = carrying(fleet.ships, 'population').length;
  const planets = view.systems[star.id];
  if (loaded === 0 || !planets) return null;
  const free = loaded - unloadingCount(orders, fleet.id, 'population');
  const here = sameHex(star.hex, fleet.hex);
  return (
    <div className="unload">
      <span className="label">
        Unload at {star.name} · {free} of {loaded} aboard free
      </span>
      {planets.map((p, i) => {
        const holder = view.colonies.find((c) => c.star === star.id && c.planet === i);
        const value = amountFor(orders, fleet.id, 'population', star.id, i);
        return (
          <div key={i} className="row">
            <span>
              {p.habitability} · cap {p.cap}
              {p.rich ? ' · rich' : ''}
              {holder ? (holder.owner === view.player ? ' · yours' : ' · enemy') : ''}
            </span>
            {p.habitability === 'barren' && !has(view.research, 'pressureDomes') ? (
              <span className="muted">needs Pressure Domes</span>
            ) : (
              <Stepper
                label={`colonists for planet ${i + 1}`}
                value={value}
                max={value + free}
                onChange={(count) =>
                  setOrders(
                    setUnload(orders, fleet.id, 'population', { star: star.id, planet: i }, count),
                  )
                }
              />
            )}
          </div>
        );
      })}
      {here && free < loaded && (
        <p className="note">Unloading transports stay here if the fleet flies on.</p>
      )}
    </div>
  );
};

export const IndustryUnload = ({ view, fleet, star, orders, setOrders }: CargoProps) => {
  const freight = carrying(fleet.ships, 'industry').length;
  const colonies = view.colonies.filter(
    (c) => c.star === star.id && c.owner === view.player && c.controller === view.player,
  );
  if (freight === 0 || colonies.length === 0) return null;
  const free = freight - unloadingCount(orders, fleet.id, 'industry');
  return (
    <div className="unload">
      <span className="label">
        Unload Industry at {star.name} · {free} of {freight} aboard free
      </span>
      {colonies.map((c) => {
        const value = amountFor(orders, fleet.id, 'industry', star.id, c.planet);
        const room = industryCap(view.research, c.population ?? 0) - (c.industry ?? 0);
        return (
          <div key={c.id} className="row">
            <span>
              planet {c.planet + 1} · industry {c.industry} · room {room}
            </span>
            <Stepper
              label={`Industry for planet ${c.planet + 1}`}
              max={Math.min(value + free, room)}
              value={value}
              onChange={(count) =>
                setOrders(
                  setUnload(
                    orders,
                    fleet.id,
                    'industry',
                    { star: star.id, planet: c.planet },
                    count,
                  ),
                )
              }
            />
          </div>
        );
      })}
    </div>
  );
};
