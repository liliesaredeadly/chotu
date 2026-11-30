/** Callers supply a fixed SQL alias, never user input. All balances use the same signed rule. */
export function entryDeltaSql(alias: 'e'): string {
  return `CASE WHEN ${alias}.kind = 'udhaar' OR (${alias}.kind = 'adjustment' AND ${alias}.adjustment_direction = 'increase') THEN ${alias}.amount_paise ELSE -${alias}.amount_paise END`;
}
