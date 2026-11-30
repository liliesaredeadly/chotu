import type { CreateEntry } from '@chotu/contracts';
import { ApiError } from '@/lib/api';

// In-memory retry identities only. No queued writes or browser storage.
const pending = new Map<string, string>();
const unresolved = new Set<string>();
function identity(ownerId: string, draft: CreateEntry) {
  return JSON.stringify([
    ownerId,
    draft.customerId,
    draft.kind,
    draft.amountPaise,
    draft.note ?? null,
    draft.transactionDate ?? null,
    draft.adjustmentDirection ?? null,
    draft.correctsEntryId ?? null,
  ]);
}
export function operationKey(ownerId: string, draft: CreateEntry) {
  const identityKey = identity(ownerId, draft);
  const prior = pending.get(identityKey);
  if (prior) return prior;
  const key = crypto.randomUUID();
  pending.set(identityKey, key);
  return key;
}
export function acknowledgeOperation(ownerId: string, draft: CreateEntry, expectedKey: string) {
  const identityKey = identity(ownerId, draft);
  if (pending.get(identityKey) !== expectedKey) return;
  pending.delete(identityKey);
  unresolved.delete(identityKey);
}
export function operationIsUnresolved(ownerId: string, draft: CreateEntry) {
  return unresolved.has(identity(ownerId, draft));
}
export function retainOperationOutcome(
  ownerId: string,
  draft: CreateEntry,
  failure: unknown,
  expectedKey: string,
) {
  const identityKey = identity(ownerId, draft);
  if (pending.get(identityKey) !== expectedKey) return operationIsUnresolved(ownerId, draft);
  if (
    failure instanceof ApiError &&
    (failure.code === 'NETWORK_UNCERTAIN' || failure.status === 0 || failure.status >= 500)
  )
    unresolved.add(identityKey);
  return operationIsUnresolved(ownerId, draft);
}
