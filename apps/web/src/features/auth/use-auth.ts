'use client';

import { useCallback, useEffect, useReducer, useState } from 'react';
import type { Session } from '@supabase/supabase-js';
import { getAuthClient, isAuthConfigured } from './client';
import { observeAuthSession, type SessionUpdate } from './session-observer';

interface AuthState {
  session: Session | null;
  loading: boolean;
  failed: boolean;
}
type AuthUpdate = SessionUpdate | { type: 'retry' };

export function reduceAuthState(state: AuthState, update: AuthUpdate): AuthState {
  if (update.type === 'retry') return { ...state, session: null, loading: true, failed: false };
  return update.type === 'failed'
    ? { ...state, session: null, loading: false, failed: true }
    : { ...state, session: update.session, loading: false, failed: false };
}

export function useAuth() {
  const configured = isAuthConfigured();
  const [{ session, loading, failed }, update] = useReducer(reduceAuthState, {
    session: null,
    loading: configured,
    failed: false,
  });
  const [revision, setRevision] = useState(0);
  const retry = useCallback(() => {
    update({ type: 'retry' });
    setRevision((value) => value + 1);
  }, []);
  useEffect(() => {
    if (!configured) return;
    return observeAuthSession(async () => (await getAuthClient()).auth, update);
  }, [configured, revision]);
  const signout = useCallback(async () => {
    const client = await getAuthClient();
    const { error } = await client.auth.signOut({ scope: 'local' });
    if (error) throw error;
    update({ type: 'session', session: null });
  }, []);
  return { configured, session, loading, failed, signout, retry };
}
