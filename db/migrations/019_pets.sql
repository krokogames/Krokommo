ALTER TABLE players ADD COLUMN IF NOT EXISTS pets JSONB NOT NULL DEFAULT '{"owned":[],"equippedId":null,"levels":{}}'::jsonb;
