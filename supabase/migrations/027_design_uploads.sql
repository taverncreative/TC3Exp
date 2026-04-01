-- Design Uploads — staging table for artwork before product assignment
CREATE TABLE design_uploads (
  id         uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name       text NOT NULL,
  image_url  text NOT NULL,
  status     text NOT NULL DEFAULT 'draft'
               CHECK (status IN ('draft', 'assigned')),
  created_at timestamptz NOT NULL DEFAULT now()
);
