CREATE TABLE IF NOT EXISTS forms (
 id INTEGER PRIMARY KEY AUTOINCREMENT,
 title TEXT NOT NULL,
 department TEXT,
 category TEXT NOT NULL DEFAULT 'Other',
 description TEXT,
 official_url TEXT NOT NULL,
 source_url TEXT UNIQUE,
 application_start TEXT,
 last_date TEXT,
 fee TEXT,
 eligibility TEXT,
 status TEXT NOT NULL DEFAULT 'upcoming',
 verification_status TEXT NOT NULL DEFAULT 'pending',
 notification_date TEXT,
 created_at TEXT NOT NULL,
 updated_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_forms_verified_date ON forms(verification_status, notification_date);
CREATE INDEX IF NOT EXISTS idx_forms_category ON forms(category);
CREATE TABLE IF NOT EXISTS sources (
 id INTEGER PRIMARY KEY AUTOINCREMENT,
 name TEXT NOT NULL,
 url TEXT NOT NULL UNIQUE,
 enabled INTEGER NOT NULL DEFAULT 1,
 last_checked TEXT,
 last_error TEXT,
 created_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS scan_logs (
 id INTEGER PRIMARY KEY AUTOINCREMENT,
 scanned_sources INTEGER NOT NULL DEFAULT 0,
 new_items INTEGER NOT NULL DEFAULT 0,
 errors TEXT,
 created_at TEXT NOT NULL
);