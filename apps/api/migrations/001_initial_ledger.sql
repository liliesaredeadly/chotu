CREATE TABLE customers (
  id uuid PRIMARY KEY,
  owner_id uuid NOT NULL,
  name text NOT NULL CHECK (char_length(name) BETWEEN 1 AND 100),
  phone text CHECK (phone IS NULL OR phone ~ '^(\+91)?[6-9][0-9]{9}$'),
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (id, owner_id)
);

CREATE INDEX customers_owner_created_idx ON customers (owner_id, created_at DESC, id DESC);

CREATE TABLE ledger_entries (
  id uuid PRIMARY KEY,
  owner_id uuid NOT NULL,
  customer_id uuid NOT NULL,
  kind text NOT NULL CHECK (kind IN ('udhaar', 'payment')),
  amount_paise integer NOT NULL CHECK (amount_paise BETWEEN 1 AND 100000000),
  note text CHECK (note IS NULL OR char_length(note) <= 500),
  idempotency_key uuid NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  FOREIGN KEY (customer_id, owner_id) REFERENCES customers (id, owner_id),
  UNIQUE (owner_id, idempotency_key)
);

CREATE INDEX entries_owner_created_idx ON ledger_entries (owner_id, created_at DESC, id DESC);
CREATE INDEX entries_customer_idx ON ledger_entries (owner_id, customer_id, created_at DESC);

-- All data access passes through the JWT-verified API. No policies grant browser/Data API access.
-- Connect the API as this migration owner (or a dedicated BYPASSRLS role with least privilege).
ALTER TABLE customers ENABLE ROW LEVEL SECURITY;
ALTER TABLE ledger_entries ENABLE ROW LEVEL SECURITY;

-- Financial records are append-only, including for the application table owner.
CREATE FUNCTION reject_ledger_mutation() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  RAISE EXCEPTION 'Ledger entries are append-only' USING ERRCODE = '55000';
END;
$$;

CREATE TRIGGER ledger_append_only
BEFORE UPDATE OR DELETE ON ledger_entries
FOR EACH ROW EXECUTE FUNCTION reject_ledger_mutation();
