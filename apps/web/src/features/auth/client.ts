import type { SupabaseClient } from '@supabase/supabase-js';
import { requestSignal } from '@/lib/request-signal';

let clientPromise: Promise<SupabaseClient> | undefined;
export function isAuthConfigured() {
  return Boolean(
    process.env.NEXT_PUBLIC_SUPABASE_URL && process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY,
  );
}

export function getAuthClient(): Promise<SupabaseClient> {
  if (!isAuthConfigured()) return Promise.reject(new Error('Auth is not configured'));
  clientPromise ??= import('@supabase/supabase-js').then(({ createClient }) =>
    createClient(
      process.env.NEXT_PUBLIC_SUPABASE_URL!,
      process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!,
      {
        auth: {
          flowType: 'pkce',
          persistSession: true,
          autoRefreshToken: true,
          detectSessionInUrl: false,
        },
        global: {
          fetch: async (input, init) => {
            const request = requestSignal(init?.signal);
            try {
              return await fetch(input, { ...init, signal: request.signal });
            } finally {
              request.dispose();
            }
          },
        },
      },
    ),
  );
  return clientPromise;
}
