-- Same tables as TABLES in postbox.ts (checked by tests/online-booking/schema.test.ts).
CREATE TABLE IF NOT EXISTS shops (
    id TEXT PRIMARY KEY, public_key TEXT NOT NULL, owner_hash TEXT NOT NULL,
    menu TEXT NOT NULL, created_at TEXT NOT NULL, updated_at TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS requests (
    id TEXT PRIMARY KEY, shop_id TEXT NOT NULL, sealed TEXT NOT NULL, treatments TEXT NOT NULL,
    start_time TEXT NOT NULL, end_time TEXT NOT NULL, link_hash TEXT NOT NULL, status TEXT NOT NULL,
    replaces TEXT, visitor TEXT NOT NULL, created_at TEXT NOT NULL);
CREATE INDEX IF NOT EXISTS requests_by_shop ON requests (shop_id, start_time);
CREATE TABLE IF NOT EXISTS alerts (
    address TEXT PRIMARY KEY, shop_id TEXT NOT NULL, created_at TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS meta (name TEXT PRIMARY KEY, value TEXT NOT NULL);
