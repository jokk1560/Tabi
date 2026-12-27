CREATE TABLE IF NOT EXISTS personal_ledger (
  id TEXT PRIMARY KEY,
  seat INTEGER NOT NULL,
  status TEXT NOT NULL DEFAULT 'confirmed',
  entry_type TEXT NOT NULL DEFAULT 'expense',
  source TEXT NOT NULL DEFAULT 'manual',
  occurred_at TEXT NOT NULL,
  amount REAL NOT NULL DEFAULT 0,
  currency TEXT NOT NULL DEFAULT 'JPY',
  twd_override REAL,
  category TEXT NOT NULL DEFAULT '其他',
  merchant TEXT NOT NULL DEFAULT '',
  note TEXT NOT NULL DEFAULT '',
  payment_label TEXT NOT NULL DEFAULT '',
  raw_text TEXT NOT NULL DEFAULT '',
  incomplete INTEGER NOT NULL DEFAULT 0,
  duplicate_of TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_personal_ledger_seat_status ON personal_ledger(seat, status, occurred_at DESC);

CREATE TABLE IF NOT EXISTS personal_settings (
  seat INTEGER PRIMARY KEY,
  budget_twd REAL NOT NULL DEFAULT 0,
  travel_mode INTEGER NOT NULL DEFAULT 0,
  travel_mode_end TEXT NOT NULL DEFAULT '2027-01-21',
  suica_balance_jpy REAL NOT NULL DEFAULT 0,
  import_token_hash TEXT,
  token_updated_at TEXT
);

CREATE TABLE IF NOT EXISTS ai_usage_log (
  id TEXT PRIMARY KEY,
  seat INTEGER NOT NULL,
  feature TEXT NOT NULL,
  provider TEXT NOT NULL,
  model TEXT NOT NULL,
  status TEXT NOT NULL,
  error TEXT,
  created_at TEXT NOT NULL
);
