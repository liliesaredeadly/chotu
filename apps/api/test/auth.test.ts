import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createLocalJWKSet, exportJWK, generateKeyPair, SignJWT } from 'jose';
import { createJwtVerifier } from '../src/auth.js';

test('JWT verification requires a signature, issuer, audience, expiry and UUID subject', async () => {
  const { publicKey, privateKey } = await generateKeyPair('ES256');
  const jwk = await exportJWK(publicKey);
  const verify = createJwtVerifier(
    'https://project.supabase.co',
    createLocalJWKSet({ keys: [{ ...jwk, kid: 'test', alg: 'ES256' }] }),
  );
  const sign = (issuer: string, subject: string, audience = 'authenticated', expired = false) =>
    new SignJWT({ role: 'authenticated' })
      .setProtectedHeader({ alg: 'ES256', kid: 'test' })
      .setIssuer(issuer)
      .setSubject(subject)
      .setAudience(audience)
      .setIssuedAt()
      .setExpirationTime(expired ? Math.floor(Date.now() / 1000) - 60 : '5m')
      .sign(privateKey);
  const issuer = 'https://project.supabase.co/auth/v1';
  const owner = '11111111-1111-4111-8111-111111111111';
  assert.deepEqual(await verify(await sign(issuer, owner)), { id: owner });
  await assert.rejects(() => verify('forged'));
  await assert.rejects(async () => verify(await sign('https://evil.example/auth/v1', owner)));
  await assert.rejects(async () => verify(await sign(issuer, owner, 'other')));
  await assert.rejects(async () => verify(await sign(issuer, owner, 'authenticated', true)));
  await assert.rejects(async () => verify(await sign(issuer, 'not-a-uuid')));
});
