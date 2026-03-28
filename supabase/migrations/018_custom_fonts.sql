-- Custom fonts table for uploaded TTF/OTF files
CREATE TABLE IF NOT EXISTS custom_fonts (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  family_name text NOT NULL UNIQUE,
  font_weight int NOT NULL DEFAULT 400,
  font_style text NOT NULL DEFAULT 'normal',
  file_url text NOT NULL,
  file_format text NOT NULL DEFAULT 'truetype', -- 'truetype' for .ttf, 'opentype' for .otf
  is_active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

-- Allow public read access (fonts need to be loaded on client)
ALTER TABLE custom_fonts ENABLE ROW LEVEL SECURITY;
CREATE POLICY "custom_fonts_public_read" ON custom_fonts
  FOR SELECT USING (true);
