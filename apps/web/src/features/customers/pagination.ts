/** Recover a list page after a matching customer is edited out of the current search. */
export function customerPageOffset(offset: number, total: number, limit = 20): number {
  const lastOffset = Math.max(0, Math.ceil(total / limit) - 1) * limit;
  return Math.min(offset, lastOffset);
}
