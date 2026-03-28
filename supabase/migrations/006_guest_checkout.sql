-- TC3 — Guest checkout support
-- Makes customer_id optional on orders and adds guest contact fields.
-- Guest orders have customer_id = NULL with contact info stored directly.
-- Real customer linkage happens when auth is added later.

ALTER TABLE orders ALTER COLUMN customer_id DROP NOT NULL;

ALTER TABLE orders ADD COLUMN guest_email text;
ALTER TABLE orders ADD COLUMN guest_name text;
