-- Do not merge customers or rewrite ledger ownership while introducing duplicate protection.
LOCK TABLE customers IN SHARE ROW EXCLUSIVE MODE;

DO $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM customers WHERE phone IS NOT NULL
    GROUP BY owner_id, right(phone, 10) HAVING count(*) > 1
  ) THEN
    RAISE EXCEPTION 'Customer migration blocked: duplicate phone numbers exist within a shop. Review customers grouped by owner_id and right(phone, 10), correct their contact details, then rerun migrations. No records were merged or deleted.';
  END IF;
END;
$$;

ALTER TABLE customers
  ADD COLUMN customer_code text,
  ADD COLUMN updated_at timestamptz NOT NULL DEFAULT now(),
  ADD COLUMN version integer NOT NULL DEFAULT 1 CHECK (version > 0),
  ADD COLUMN phone_normalized text GENERATED ALWAYS AS (
    CASE WHEN phone IS NULL THEN NULL ELSE '+91' || right(phone, 10) END
  ) STORED;

-- Full UUID hex is deterministic and collision-free for existing globally unique UUIDs.
UPDATE customers SET customer_code = upper(replace(id::text, '-', '')), updated_at = created_at;

ALTER TABLE customers
  ALTER COLUMN customer_code SET NOT NULL,
  ADD CONSTRAINT customers_code_format CHECK (customer_code ~ '^[A-Z0-9][A-Z0-9-]{0,31}$'),
  ADD CONSTRAINT customers_owner_code_key UNIQUE (owner_id, customer_code);

CREATE UNIQUE INDEX customers_owner_phone_key
  ON customers (owner_id, phone_normalized) WHERE phone_normalized IS NOT NULL;
