ALTER TABLE players ADD COLUMN IF NOT EXISTS rubies INTEGER NOT NULL DEFAULT 0 CHECK (rubies >= 0);

ALTER TABLE payments ADD COLUMN IF NOT EXISTS reward_currency TEXT NOT NULL DEFAULT 'gold' CHECK (reward_currency IN ('gold', 'rubies'));
ALTER TABLE payments ADD COLUMN IF NOT EXISTS ruby_reward INTEGER NOT NULL DEFAULT 0 CHECK (ruby_reward >= 0);
