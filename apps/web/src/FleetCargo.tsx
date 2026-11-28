import {
  type Cargo,
  carrying,
  type Fleet,
  type GameView,
  industryCap,
  type MergeOrder,
  type Order,
  type Star,
  type UnloadOrder,
} from '@driftward/rules';

const sameHex = (a: Fleet['hex'], b: Fleet['hex']) => a.q === b.q && a.r === b.r;

export const unloadOf = (orders: readonly Order[], fleet: string, cargo: Cargo) =>
  orders.find(
    (o): o is UnloadOrder =>
      o.type === 'unload' && o.fleet === fleet && (o.cargo ?? 'population') === cargo,
  );

export const withoutUnload = (orders: readonly Order[], fleet: string, cargo: Cargo) =>
  orders.filter((o) => o !== unloadOf(orders, fleet, cargo));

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
  return (
    <div className="split">
      {others.map((f) => (
        <button
          type="button"
          key={f.id}
          className={joined.includes(f.id) ? 'primary' : ''}
          onClick={() => toggle(f.id)}
        >
          {joined.includes(f.id) ? `Cancel merging ${f.id}` : `Merge ${f.id} into ${fleet.id}`}
        </button>
      ))}
    </div>
  );
};

export const IndustryUnload = ({
  view,
  fleet,
  star,
  orders,
  setOrders,
}: {
  view: GameView;
  fleet: Fleet;
  star: Star;
  orders: Order[];
  setOrders: (orders: Order[]) => void;
}) => {
  const freight = carrying(fleet.ships, 'industry').length;
  const colonies = view.colonies.filter(
    (c) => c.star === star.id && c.owner === view.player && c.controller === view.player,
  );
  if (freight === 0 || colonies.length === 0) return null;
  const unload = unloadOf(orders, fleet.id, 'industry');
  return (
    <div className="unload">
      <p>
        Unload Industry at {star.name} ({freight} carried):
      </p>
      {colonies.map((c) => {
        const active = unload?.target.planet === c.planet;
        const room = industryCap(view.research, c.population ?? 0) - (c.industry ?? 0);
        return (
          <div key={c.id} className="row">
            <span>
              planet {c.planet + 1} · industry {c.industry} · room {room}
            </span>
            <input
              type="number"
              min={0}
              max={Math.min(freight, room)}
              value={active ? unload.count : 0}
              onChange={(e) => {
                const count = Number(e.target.value);
                const rest = withoutUnload(orders, fleet.id, 'industry');
                setOrders(
                  count > 0
                    ? [
                        ...rest,
                        {
                          type: 'unload',
                          fleet: fleet.id,
                          target: { star: star.id, planet: c.planet },
                          count,
                          cargo: 'industry',
                        },
                      ]
                    : rest,
                );
              }}
            />
          </div>
        );
      })}
    </div>
  );
};
