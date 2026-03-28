-- Add print cutoff timestamp to orders.
-- Null means no cutoff (backwards compat for existing orders).
ALTER TABLE orders ADD COLUMN print_cutoff_at timestamptz;
