import type { Metadata } from 'next';
import { AuthCallback } from './auth-callback';

export const metadata: Metadata = { title: 'Sign in · CHOTU', referrer: 'no-referrer' };

export default function AuthCallbackPage() {
  return <AuthCallback />;
}
