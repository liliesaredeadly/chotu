import type { AuthChangeEvent, Session } from '@supabase/supabase-js';

interface SessionAuth {
  onAuthStateChange(callback: (event: AuthChangeEvent, session: Session | null) => void): {
    data: { subscription: { unsubscribe(): void } };
  };
  getSession(): Promise<{ data: { session: Session | null }; error: unknown }>;
}

export type SessionUpdate = { type: 'session'; session: Session | null } | { type: 'failed' };

export function observeAuthSession(
  loadAuth: () => Promise<SessionAuth>,
  update: (next: SessionUpdate) => void,
): () => void {
  let active = true;
  let eventRevision = 0;
  let hasLiveEvent = false;
  const initialRevision = eventRevision;
  let unsubscribe: (() => void) | undefined;
  void loadAuth()
    .then(async (auth) => {
      if (!active) return;
      const { data } = auth.onAuthStateChange((event, session) => {
        if (!active) return;
        // INITIAL_SESSION is an async storage snapshot, so it cannot replace a live event.
        if (event === 'INITIAL_SESSION' && hasLiveEvent) return;
        if (event !== 'INITIAL_SESSION') hasLiveEvent = true;
        ++eventRevision;
        update({ type: 'session', session });
      });
      unsubscribe = () => data.subscription.unsubscribe();
      if (!active) {
        unsubscribe();
        unsubscribe = undefined;
        return;
      }
      const result = await auth.getSession();
      // Auth events are authoritative, including events emitted during subscription setup.
      if (!active || eventRevision !== initialRevision) return;
      if (result.error) throw result.error;
      update({ type: 'session', session: result.data.session });
    })
    .catch(() => {
      if (active && eventRevision === initialRevision) update({ type: 'failed' });
    });
  return () => {
    active = false;
    unsubscribe?.();
    unsubscribe = undefined;
  };
}
