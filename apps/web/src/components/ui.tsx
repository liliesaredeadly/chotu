'use client';

import { Fragment, useEffect, useRef, useId } from 'react';
import type {
  ButtonHTMLAttributes,
  InputHTMLAttributes,
  SelectHTMLAttributes,
  ReactNode,
} from 'react';
import { Icon } from './icon';
import { ChotuMascot } from './chotu-mascot';

/** Unmount all account-bound state on session loss or account change, before effects run. */
export function AccountBoundary({ ownerId, children }: { ownerId?: string; children: ReactNode }) {
  return <Fragment key={ownerId ?? 'signed-out'}>{children}</Fragment>;
}

export function Button({
  variant = 'primary',
  className = '',
  busy = false,
  children,
  ...props
}: ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: 'primary' | 'secondary' | 'ghost';
  busy?: boolean;
}) {
  return (
    <button
      type="button"
      {...props}
      className={`button ${variant} ${className}`}
      aria-busy={busy || undefined}
      disabled={props.disabled || busy}
    >
      {busy && <span className="spinner" aria-hidden="true" />}
      {children}
    </button>
  );
}

export function Field({
  label,
  hint,
  error,
  ...props
}: InputHTMLAttributes<HTMLInputElement> & { label: string; hint?: string; error?: string }) {
  const fallback = useId();
  const id = props.id || fallback;
  return (
    <div className="field">
      <label htmlFor={id}>{label}</label>
      <input
        {...props}
        id={id}
        aria-invalid={!!error}
        aria-describedby={error ? `${id}-error` : hint ? `${id}-hint` : undefined}
      />
      {error ? (
        <p id={`${id}-error`} className="field-error">
          {error}
        </p>
      ) : hint ? (
        <p id={`${id}-hint`} className="field-hint">
          {hint}
        </p>
      ) : null}
    </div>
  );
}

/** Native popup geometry is intentional for Android and keyboard accessibility. */
export function Select({
  label,
  hint,
  error,
  children,
  ...props
}: SelectHTMLAttributes<HTMLSelectElement> & { label: string; hint?: string; error?: string }) {
  const fallback = useId();
  const id = props.id || fallback;
  return (
    <div className="field">
      <label htmlFor={id}>{label}</label>
      <select
        {...props}
        id={id}
        aria-invalid={!!error}
        aria-describedby={error ? `${id}-error` : hint ? `${id}-hint` : undefined}
      >
        {children}
      </select>
      {error ? (
        <p id={`${id}-error`} className="field-error">
          {error}
        </p>
      ) : hint ? (
        <p id={`${id}-hint`} className="field-hint">
          {hint}
        </p>
      ) : null}
    </div>
  );
}

export function Dialog({
  open,
  onClose,
  title,
  closeLabel,
  busy = false,
  children,
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  closeLabel: string;
  busy?: boolean;
  children: ReactNode;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  useEffect(() => {
    const dialog = ref.current;
    if (!dialog) return;
    const trigger = document.activeElement as HTMLElement | null;
    if (open && !dialog.open) dialog.showModal();
    if (!open && dialog.open) dialog.close();
    if (open) {
      const previous = document.body.style.overflow;
      document.body.style.overflow = 'hidden';
      return () => {
        dialog.close();
        document.body.style.overflow = previous;
        trigger?.focus();
      };
    }
  }, [open]);
  return (
    <dialog
      ref={ref}
      className="dialog"
      aria-labelledby={titleId}
      onCancel={(e) => {
        e.preventDefault();
        if (!busy) onClose();
      }}
    >
      <div className="dialog-header">
        <h2 id={titleId}>{title}</h2>
        <Button
          variant="ghost"
          className="icon-button"
          onClick={onClose}
          disabled={busy}
          aria-label={closeLabel}
        >
          <Icon name="close" />
        </Button>
      </div>
      {children}
    </dialog>
  );
}

export function EmptyState({
  title,
  hint,
  children,
}: {
  title: string;
  hint: string;
  children?: ReactNode;
}) {
  return (
    <div className="empty-state">
      <ChotuMascot size="medium" className="empty-mascot" />
      <h3>{title}</h3>
      <p>{hint}</p>
      {children}
    </div>
  );
}

export function Pagination({
  offset,
  total,
  limit,
  onChange,
  previous,
  next,
  page,
  of,
  disabled = false,
}: {
  offset: number;
  total: number;
  limit: number;
  onChange: (offset: number) => void;
  previous: string;
  next: string;
  page: string;
  of: string;
  disabled?: boolean;
}) {
  // A shrinking result set must never remove the way back from a later page.
  if (total <= limit && offset === 0) return null;
  return (
    <nav className="pagination" aria-label={page}>
      <Button
        variant="secondary"
        disabled={disabled || offset === 0}
        onClick={() => onChange(Math.max(0, offset - limit))}
      >
        {previous}
      </Button>
      <span>
        {page} {Math.floor(offset / limit) + 1}
        {offset < total ? ` ${of} ${Math.ceil(total / limit)}` : ''}
      </span>
      <Button
        variant="secondary"
        disabled={disabled || offset + limit >= total}
        onClick={() => onChange(offset + limit)}
      >
        {next}
      </Button>
    </nav>
  );
}
