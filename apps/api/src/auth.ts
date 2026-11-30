import { createRemoteJWKSet, jwtVerify, type JWTVerifyGetKey } from 'jose';
import { z } from 'zod';

export interface Identity {
  id: string;
}
export type TokenVerifier = (token: string) => Promise<Identity>;

export function createJwtVerifier(supabaseUrl: string, keySet?: JWTVerifyGetKey): TokenVerifier {
  const issuer = `${supabaseUrl.replace(/\/$/, '')}/auth/v1`;
  const keys =
    keySet ??
    createRemoteJWKSet(new URL(`${issuer}/.well-known/jwks.json`), {
      timeoutDuration: 5_000,
      cooldownDuration: 30_000,
      cacheMaxAge: 10 * 60_000,
    });
  return async (token) => {
    const { payload } = await jwtVerify(token, keys, {
      issuer,
      audience: 'authenticated',
      algorithms: ['ES256', 'RS256'],
      requiredClaims: ['sub', 'exp', 'iat', 'aud', 'iss'],
    });
    if (payload.role !== 'authenticated') throw new Error('Invalid authenticated role');
    return { id: z.uuid().parse(payload.sub) };
  };
}
