-- Day numbers start at 1970-01-01 in Japan. Only completed spins create a row.
CREATE TABLE IF NOT EXISTS play_days (
  player TEXT NOT NULL,
  day INTEGER NOT NULL,
  prior INTEGER NOT NULL,
  manual INTEGER NOT NULL,
  auto INTEGER NOT NULL,
  manual_ms INTEGER NOT NULL,
  auto_ms INTEGER NOT NULL,
  goals INTEGER NOT NULL,
  PRIMARY KEY (player, day)
) WITHOUT ROWID;
