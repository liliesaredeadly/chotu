-- Add audit metadata without rewriting any existing monetary record.
ALTER TABLE ledger_entries
  DROP CONSTRAINT ledger_entries_kind_check,
  ADD CONSTRAINT ledger_entries_kind_check CHECK (kind IN ('udhaar', 'payment', 'adjustment')),
  ADD COLUMN transaction_date date CHECK (transaction_date >= DATE '2000-01-01'),
  ADD COLUMN transaction_date_explicit boolean NOT NULL DEFAULT false,
  ADD COLUMN customer_name_snapshot text CHECK (customer_name_snapshot IS NULL OR char_length(customer_name_snapshot) BETWEEN 1 AND 100),
  ADD COLUMN adjustment_direction text CHECK (adjustment_direction IN ('increase', 'decrease')),
  ADD COLUMN corrects_entry_id uuid,
  ADD COLUMN previous_balance_paise bigint CHECK (previous_balance_paise >= 0),
  ADD COLUMN current_balance_paise bigint CHECK (current_balance_paise >= 0),
  ADD CONSTRAINT ledger_entry_owner_customer_key UNIQUE (id, customer_id, owner_id),
  ADD CONSTRAINT ledger_correction_same_customer_fk FOREIGN KEY (corrects_entry_id, customer_id, owner_id)
    REFERENCES ledger_entries (id, customer_id, owner_id),
  ADD CONSTRAINT ledger_adjustment_audit_check CHECK (
    (kind = 'adjustment' AND adjustment_direction IS NOT NULL AND corrects_entry_id IS NOT NULL
      AND note IS NOT NULL AND char_length(btrim(note)) > 0)
    OR (kind IN ('udhaar', 'payment') AND adjustment_direction IS NULL AND corrects_entry_id IS NULL)
  ),
  ADD CONSTRAINT ledger_receipt_snapshot_check CHECK (
    (previous_balance_paise IS NULL AND current_balance_paise IS NULL)
    OR (previous_balance_paise IS NOT NULL AND current_balance_paise IS NOT NULL
      AND current_balance_paise = previous_balance_paise + CASE
        WHEN kind = 'udhaar' OR (kind = 'adjustment' AND adjustment_direction = 'increase')
          THEN amount_paise ELSE -amount_paise END)
  );

CREATE INDEX ledger_correction_reference_idx ON ledger_entries (owner_id, corrects_entry_id)
  WHERE corrects_entry_id IS NOT NULL;

-- A reconciled unused request key can never be reused, including by a delayed original request.
CREATE TABLE ledger_request_retirements (
  owner_id uuid NOT NULL,
  idempotency_key uuid NOT NULL,
  customer_id uuid NOT NULL,
  retired_at timestamptz NOT NULL DEFAULT clock_timestamp(),
  PRIMARY KEY (owner_id, idempotency_key),
  FOREIGN KEY (customer_id, owner_id) REFERENCES customers (id, owner_id)
);
ALTER TABLE ledger_request_retirements ENABLE ROW LEVEL SECURITY;
CREATE TRIGGER retired_request_append_only
BEFORE UPDATE OR DELETE ON ledger_request_retirements
FOR EACH ROW EXECUTE FUNCTION reject_ledger_mutation();
