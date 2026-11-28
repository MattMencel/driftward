import { useEffect, useState } from 'react';
import { OrdersScreen } from './OrdersScreen';
import { GameOver, Handoff, Setup } from './screens';
import { loadSession, type Session, saveSession, startSession, submitOrders } from './session';

export const App = () => {
  const [session, setSession] = useState<Session | null>(null);
  const [saved] = useState(loadSession);

  useEffect(() => {
    if (session) saveSession(session);
  }, [session]);

  if (!session) {
    return (
      <Setup
        saved={saved?.state ?? null}
        onResume={() =>
          saved && setSession(saved.phase === 'orders' ? { ...saved, phase: 'handoff' } : saved)
        }
        onStart={(c) =>
          setSession(
            startSession({
              players: c.players,
              seed: c.seed,
              lastTurn: c.lastTurn,
              names: c.names,
              ...(c.goal ? { goal: c.goal } : {}),
            }),
          )
        }
      />
    );
  }

  const quit = () => {
    saveSession(null);
    setSession(null);
  };

  if (session.phase === 'over') return <GameOver state={session.state} onNew={quit} />;
  if (session.phase === 'handoff') {
    return (
      <Handoff
        state={session.state}
        player={session.current}
        onReady={() => setSession({ ...session, phase: 'orders' })}
      />
    );
  }
  return (
    <OrdersScreen
      key={`${session.state.turn}-${session.current}`}
      session={session}
      asleep={session.asleep?.[session.current] ?? []}
      onSleep={(ids) =>
        setSession({ ...session, asleep: { ...session.asleep, [session.current]: ids } })
      }
      plan={session.plans?.[session.current] ?? []}
      onPlan={(plan) =>
        setSession({ ...session, plans: { ...session.plans, [session.current]: plan } })
      }
      onSubmit={(orders) => setSession(submitOrders(session, orders))}
      onQuit={quit}
    />
  );
};
