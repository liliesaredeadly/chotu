'use client';

import { useId, useRef, useState } from 'react';
import type { FormEvent } from 'react';
import type { Customer } from '@chotu/contracts';
import { Button, Dialog, Field } from '@/components/ui';
import { api, ApiError } from '@/lib/api';
import { writeError } from '@/lib/form-errors';
import type { Copy } from '@/lib/i18n';
import { validateCustomerDraft } from './customer-input';

interface CustomerDialogProps {
  open: boolean;
  onClose: () => void;
  onSaved: (customer: Customer) => void;
  token: string;
  copy: Copy;
  customer?: Customer;
  onReload?: () => void;
}

export function CustomerDialog({
  open,
  onClose,
  onSaved,
  token,
  copy,
  customer,
  onReload,
}: CustomerDialogProps) {
  const id = useId();
  const submitting = useRef(false);
  const [name, setName] = useState(customer?.name || '');
  const [phone, setPhone] = useState(customer?.phone || '');
  const [customerCode, setCustomerCode] = useState(customer?.customerCode || '');
  const [errors, setErrors] = useState<{ name?: string; phone?: string; customerCode?: string }>(
    {},
  );
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [uncertain, setUncertain] = useState(false);
  const [conflict, setConflict] = useState(false);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (submitting.current || uncertain) return;
    const draft = validateCustomerDraft({ name, phone, customerCode }, !!customer);
    const nextErrors = {
      name: draft.errors.name ? copy.invalidName : undefined,
      phone: draft.errors.phone ? copy.invalidPhone : undefined,
      customerCode: draft.errors.customerCode ? copy.invalidCustomerCode : undefined,
    };
    setErrors(nextErrors);
    const first = nextErrors.name
      ? `${id}-name`
      : nextErrors.phone
        ? `${id}-phone`
        : nextErrors.customerCode
          ? `${id}-code`
          : null;
    if (first) {
      document.getElementById(first)?.focus();
      return;
    }
    if (!draft.phone) return;
    if (!token) {
      setError(copy.sessionExpired);
      return;
    }
    if (!navigator.onLine) {
      setError(copy.offline);
      return;
    }
    submitting.current = true;
    setBusy(true);
    setError('');
    setConflict(false);
    try {
      const saved = await api<Customer>(
        customer ? `/v1/customers/${encodeURIComponent(customer.id)}` : '/v1/customers',
        token,
        {
          method: customer ? 'PATCH' : 'POST',
          body: {
            name: draft.name,
            phone: draft.phone,
            ...(draft.customerCode ? { customerCode: draft.customerCode } : {}),
            ...(customer ? { version: customer.version } : {}),
          },
        },
      );
      if (!customer) {
        setName('');
        setPhone('');
        setCustomerCode('');
      }
      setErrors({});
      onSaved(saved);
      onClose();
    } catch (failure) {
      const code = failure instanceof ApiError ? failure.code : '';
      if (code === 'DUPLICATE_PHONE' || code === 'DUPLICATE_CUSTOMER_CODE') {
        const field = code === 'DUPLICATE_PHONE' ? 'phone' : 'customerCode';
        setErrors({
          [field]: field === 'phone' ? copy.duplicatePhone : copy.duplicateCustomerCode,
        });
        document.getElementById(field === 'phone' ? `${id}-phone` : `${id}-code`)?.focus();
      } else if (code === 'CUSTOMER_VERSION_CONFLICT') {
        setConflict(true);
        setError(copy.customerVersionConflict);
      } else {
        setError(
          customer && code === 'NETWORK_UNCERTAIN'
            ? copy.editUncertain
            : writeError(failure, copy, 'customer'),
        );
      }
      setUncertain(code === 'NETWORK_UNCERTAIN');
    } finally {
      submitting.current = false;
      setBusy(false);
    }
  }

  function close() {
    if (submitting.current) return;
    setUncertain(false);
    setError('');
    setConflict(false);
    setErrors({});
    onClose();
  }

  return (
    <Dialog
      open={open}
      onClose={close}
      title={customer ? copy.editCustomer : copy.addCustomer}
      closeLabel={copy.cancel}
      busy={busy}
    >
      <form
        className="dialog-body form-stack"
        noValidate
        onSubmit={submit}
        onKeyDown={(event) => {
          if (event.key === 'Enter' && event.nativeEvent.isComposing) event.preventDefault();
        }}
      >
        <Field
          id={`${id}-name`}
          label={copy.name}
          hint={copy.nameHint}
          error={errors.name}
          value={name}
          onChange={(event) => setName(event.target.value)}
          autoComplete="name"
          maxLength={100}
          required
          disabled={busy || uncertain}
          autoFocus
        />
        <Field
          id={`${id}-phone`}
          label={copy.phone}
          hint={copy.phoneHint}
          error={errors.phone}
          value={phone}
          onChange={(event) => setPhone(event.target.value)}
          type="tel"
          inputMode="tel"
          autoComplete="tel"
          maxLength={24}
          required
          disabled={busy || uncertain}
        />
        <Field
          id={`${id}-code`}
          label={copy.customerCode}
          hint={copy.customerCodeHint}
          error={errors.customerCode}
          value={customerCode}
          onChange={(event) => setCustomerCode(event.target.value)}
          autoComplete="off"
          autoCapitalize="characters"
          spellCheck={false}
          maxLength={32}
          required={!!customer}
          disabled={busy || uncertain}
        />
        {error && (
          <p className="form-error" role="alert">
            {error}
          </p>
        )}
        {customer && onReload && (conflict || uncertain) && (
          <Button variant="secondary" onClick={onReload} disabled={busy}>
            {copy.reloadCustomer}
          </Button>
        )}
        <div className="dialog-actions">
          <Button variant="secondary" onClick={close} disabled={busy}>
            {copy.cancel}
          </Button>
          <Button type="submit" busy={busy} disabled={uncertain}>
            {busy ? copy.saving : customer ? copy.saveChanges : copy.saveCustomer}
          </Button>
        </div>
      </form>
    </Dialog>
  );
}
