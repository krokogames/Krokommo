CREATE TABLE IF NOT EXISTS payments (
  id UUID PRIMARY KEY,
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  provider TEXT NOT NULL CHECK (provider IN ('paypal', 'gopay')),
  package_id TEXT NOT NULL,
  amount_czk INTEGER NOT NULL CHECK (amount_czk > 0),
  currency TEXT NOT NULL DEFAULT 'CZK' CHECK (currency = 'CZK'),
  gold_reward INTEGER NOT NULL CHECK (gold_reward >= 0),
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'paid', 'failed', 'cancelled')),
  provider_payment_id TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  paid_at TIMESTAMPTZ
);

CREATE UNIQUE INDEX IF NOT EXISTS payments_provider_payment_idx
  ON payments (provider, provider_payment_id)
  WHERE provider_payment_id IS NOT NULL;

CREATE INDEX IF NOT EXISTS payments_user_idx ON payments (user_id, created_at DESC);
