CREATE TABLE IF NOT EXISTS tournament_entries (
  tournament_id TEXT NOT NULL,
  player_id UUID NOT NULL REFERENCES players(id) ON DELETE CASCADE,
  current_round INTEGER NOT NULL DEFAULT 0,
  status TEXT NOT NULL DEFAULT 'registered' CHECK (status IN ('registered', 'completed', 'claimed')),
  registered_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  completed_at TIMESTAMPTZ,
  claimed_at TIMESTAMPTZ,
  PRIMARY KEY (tournament_id, player_id)
);

CREATE INDEX IF NOT EXISTS tournament_entries_player_idx ON tournament_entries (player_id, registered_at);
