'use client';

import { useId, useRef, useState } from 'react';
import type { FormEvent } from 'react';
import { normalizeIndianMobile } from '@chotu/contracts';
import { Button, Dialog, Field } from '@/components/ui';
import type { Copy } from '@/lib/i18n';
import { getAuthClient } from './client';
import { emailLinkRedirectUrl } from './email-link';
import { authErrorMessage } from './errors';
import { requestPhoneCode, verifyPhoneCode } from './phone-signin';

export function AuthDialog({
  open,
  onClose,
  copy,
}: {
  open: boolean;
  onClose: () => void;
  copy: Copy;
}) {
  const id = useId();
  const submitting = useRef(false);
  const [method, setMethod] = useState<'phone' | 'email'>('phone');
  const [phone, setPhone] = useState('');
  const [email, setEmail] = useState('');
  const [code, setCode] = useState('');
  const [stage, setStage] = useState<'identifier' | 'code'>('identifier');
  const [showCode, setShowCode] = useState(false);
  const [busy, setBusy] = useState(false);
  const [fieldError, setFieldError] = useState('');
  const [error, setError] = useState('');

  async function authenticate(requestCode: boolean) {
    if (submitting.current) return;
    const valid = requestCode
      ? method === 'phone'
        ? normalizeIndianMobile(phone) !== null
        : /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())
      : /^\d{6,10}$/.test(code.trim());
    if (!valid) {
      setFieldError(
        requestCode
          ? method === 'phone'
            ? copy.invalidPhone
            : copy.invalidEmail
          : method === 'phone'
            ? copy.invalidSmsCode
            : copy.invalidCode,
      );
      document.getElementById(`${id}-${requestCode ? method : 'code'}`)?.focus();
      return;
    }
    if (!navigator.onLine) {
      setError(copy.offline);
      return;
    }
    submitting.current = true;
    setBusy(true);
    setFieldError('');
    setError('');
    try {
      const client = await getAuthClient();
      if (requestCode) {
        if (method === 'phone') {
          setPhone(await requestPhoneCode(client.auth, phone));
        } else {
          const { error: failure } = await client.auth.signInWithOtp({
            email: email.trim(),
            options: { emailRedirectTo: emailLinkRedirectUrl(window.location.origin) },
          });
          if (failure) throw failure;
        }
        setCode('');
        setShowCode(false);
        setStage('code');
        window.setTimeout(() => document.getElementById(`${id}-code`)?.focus(), 0);
      } else {
        if (method === 'phone') {
          await verifyPhoneCode(client.auth, phone, code);
        } else {
          const { data, error: failure } = await client.auth.verifyOtp({
            email: email.trim(),
            token: code.trim(),
            type: 'email',
          });
          if (failure || !data.session) throw failure || new Error('Session missing');
        }
        setCode('');
        setStage('identifier');
        onClose();
      }
    } catch (failure) {
      setError(authErrorMessage(failure, copy));
    } finally {
      submitting.current = false;
      setBusy(false);
    }
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    void authenticate(stage === 'identifier');
  }

  function changeMethod() {
    setMethod(method === 'phone' ? 'email' : 'phone');
    setStage('identifier');
    setCode('');
    setShowCode(false);
    setFieldError('');
    setError('');
  }

  function close() {
    if (submitting.current) return;
    setFieldError('');
    setError('');
    setCode('');
    setShowCode(false);
    onClose();
  }

  return (
    <Dialog open={open} onClose={close} title={copy.signin} closeLabel={copy.cancel} busy={busy}>
      <form
        className="dialog-body form-stack"
        noValidate
        onSubmit={submit}
        onKeyDown={(event) => {
          if (event.key === 'Enter' && event.nativeEvent.isComposing) event.preventDefault();
        }}
      >
        {stage === 'identifier' && (
          <p className="field-hint">
            {method === 'phone' ? copy.signInPhoneHint : copy.signInEmailHint}
          </p>
        )}
        {stage === 'identifier' ? (
          method === 'phone' ? (
            <Field
              id={`${id}-phone`}
              label={copy.signInPhoneLabel}
              hint={copy.signInPhoneFormat}
              value={phone}
              onChange={(event) => setPhone(event.target.value)}
              type="tel"
              inputMode="tel"
              autoComplete="tel"
              maxLength={24}
              error={fieldError}
              required
              disabled={busy}
              autoFocus
            />
          ) : (
            <Field
              id={`${id}-email`}
              label={copy.email}
              value={email}
              onChange={(event) => setEmail(event.target.value)}
              type="email"
              inputMode="email"
              autoComplete="email"
              maxLength={254}
              error={fieldError}
              required
              disabled={busy}
              autoFocus
            />
          )
        ) : (
          <>
            <p className="inline-status" role="status">
              {method === 'phone' ? copy.signInPhoneSent : copy.signInEmailSent}
            </p>
            <p className="field-hint">{method === 'phone' ? phone : email}</p>
            <Field
              id={`${id}-code`}
              label={method === 'phone' ? copy.smsCode : copy.code}
              value={code}
              onChange={(event) => setCode(event.target.value)}
              inputMode="numeric"
              type={showCode ? 'text' : 'password'}
              autoComplete="one-time-code"
              minLength={6}
              maxLength={10}
              error={fieldError}
              required
              disabled={busy}
            />
            <Button
              variant="ghost"
              disabled={busy}
              aria-pressed={showCode}
              onClick={() => setShowCode(!showCode)}
            >
              {showCode ? copy.hideSignInCode : copy.showSignInCode}
            </Button>
            <Button variant="ghost" disabled={busy} onClick={() => void authenticate(true)}>
              {copy.resendSignInCode}
            </Button>
            <Button
              variant="ghost"
              disabled={busy}
              onClick={() => {
                setStage('identifier');
                setCode('');
                setFieldError('');
                setError('');
              }}
            >
              {method === 'phone' ? copy.changePhone : copy.changeEmail}
            </Button>
          </>
        )}
        <Button variant="ghost" disabled={busy} onClick={changeMethod}>
          {method === 'phone' ? copy.useEmailSignIn : copy.usePhoneSignIn}
        </Button>
        {stage === 'identifier' && method === 'phone' && (
          <p className="field-hint">{copy.existingEmailAccount}</p>
        )}
        {error && (
          <p className="form-error" role="alert">
            {error}
          </p>
        )}
        <div className="dialog-actions">
          <Button variant="secondary" onClick={close} disabled={busy}>
            {copy.cancel}
          </Button>
          <Button type="submit" busy={busy}>
            {stage === 'identifier'
              ? method === 'phone'
                ? copy.sendSmsCode
                : copy.sendSignInLink
              : copy.verify}
          </Button>
        </div>
      </form>
    </Dialog>
  );
}
