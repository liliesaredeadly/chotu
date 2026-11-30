'use client';
import { useState } from 'react';
import type { CreateEntry, Customer } from '@chotu/contracts';
import { Dialog } from '@/components/ui';
import type { Copy, Locale } from '@/lib/i18n';
import { TransactionReview } from './transaction-review';

export function ConfirmationDialog({
  open,
  draft,
  customer,
  token,
  ownerId,
  copy,
  locale,
  onClose,
  onCancel,
  onSaved,
  onNew,
}: {
  open: boolean;
  draft: CreateEntry;
  customer: Customer;
  token: string;
  ownerId: string;
  copy: Copy;
  locale: Locale;
  onClose: () => void;
  onCancel?: () => void;
  onSaved: () => void;
  onNew: () => void;
}) {
  const [busy, setBusy] = useState(false);
  return (
    <Dialog
      open={open}
      onClose={onClose}
      title={copy.reviewTransaction}
      closeLabel={copy.cancel}
      busy={busy}
    >
      <div className="dialog-body">
        <TransactionReview
          draft={draft}
          customer={customer}
          token={token}
          ownerId={ownerId}
          copy={copy}
          locale={locale}
          onBack={onClose}
          onCancel={onCancel || onClose}
          onSaved={onSaved}
          onNew={onNew}
          onBusyChange={setBusy}
        />
      </div>
    </Dialog>
  );
}
