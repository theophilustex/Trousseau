import { sqlite } from './index.js';

export function runMigrations() {
  // Execute table creation statements idempotently
  sqlite.exec(`
    CREATE TABLE IF NOT EXISTS users (
      id TEXT PRIMARY KEY,
      username TEXT NOT NULL UNIQUE,
      password_hash TEXT NOT NULL,
      display_name TEXT NOT NULL,
      email TEXT UNIQUE,
      is_admin INTEGER NOT NULL DEFAULT 0,
      location_city TEXT,
      location_lat REAL,
      location_lon REAL,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS password_reset_tokens (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      token_hash TEXT NOT NULL,
      expires_at TEXT NOT NULL,
      used_at TEXT,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS server_logs (
      id TEXT PRIMARY KEY,
      level TEXT NOT NULL,
      category TEXT NOT NULL,
      message TEXT NOT NULL,
      details TEXT,
      user_id TEXT,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS clothing_items (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      name TEXT NOT NULL,
      category TEXT NOT NULL,
      subcategory TEXT,
      brand TEXT,
      size TEXT,
      colors TEXT NOT NULL DEFAULT '[]',
      season TEXT NOT NULL DEFAULT 'all_season',
      tags TEXT NOT NULL DEFAULT '[]',
      image_url TEXT,
      thumbnail_url TEXT,
      has_transparent_bg INTEGER NOT NULL DEFAULT 0,
      wears_since_wash INTEGER NOT NULL DEFAULT 0,
      max_wears_before_wash INTEGER NOT NULL DEFAULT 2,
      total_lifetime_wears INTEGER NOT NULL DEFAULT 0,
      total_washes INTEGER NOT NULL DEFAULT 0,
      status TEXT NOT NULL DEFAULT 'clean',
      min_temp_c REAL,
      max_temp_c REAL,
      rain_friendly INTEGER NOT NULL DEFAULT 0,
      notes TEXT,
      last_worn_at TEXT,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS outfits (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      name TEXT NOT NULL,
      occasion TEXT NOT NULL DEFAULT 'casual',
      season TEXT NOT NULL DEFAULT 'all_season',
      is_public INTEGER NOT NULL DEFAULT 0,
      item_ids TEXT NOT NULL DEFAULT '[]',
      wear_count INTEGER NOT NULL DEFAULT 0,
      last_worn_at TEXT,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS wear_logs (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      outfit_id TEXT REFERENCES outfits(id) ON DELETE SET NULL,
      item_ids TEXT NOT NULL DEFAULT '[]',
      date TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'planned',
      notes TEXT,
      confirmed_at TEXT,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS ratings (
      id TEXT PRIMARY KEY,
      outfit_id TEXT NOT NULL REFERENCES outfits(id) ON DELETE CASCADE,
      user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      rater_type TEXT NOT NULL,
      rater_name TEXT NOT NULL,
      stars INTEGER NOT NULL,
      feedback TEXT,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS comments (
      id TEXT PRIMARY KEY,
      outfit_id TEXT NOT NULL REFERENCES outfits(id) ON DELETE CASCADE,
      user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      user_name TEXT NOT NULL,
      content TEXT NOT NULL,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS weather_cache (
      id TEXT PRIMARY KEY,
      city TEXT,
      lat REAL NOT NULL,
      lon REAL NOT NULL,
      date TEXT NOT NULL,
      temp_current_c REAL NOT NULL,
      temp_high_c REAL NOT NULL,
      temp_low_c REAL NOT NULL,
      precipitation_probability REAL NOT NULL,
      weather_code INTEGER NOT NULL,
      description TEXT NOT NULL,
      is_raining INTEGER NOT NULL,
      fetched_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS trips (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      name TEXT NOT NULL,
      destination TEXT NOT NULL,
      start_date TEXT NOT NULL,
      end_date TEXT NOT NULL,
      item_ids TEXT NOT NULL DEFAULT '[]',
      packed_item_ids TEXT NOT NULL DEFAULT '[]',
      notes TEXT,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE INDEX IF NOT EXISTS idx_clothing_items_user_id ON clothing_items(user_id);
    CREATE INDEX IF NOT EXISTS idx_clothing_items_category ON clothing_items(category);
    CREATE INDEX IF NOT EXISTS idx_clothing_items_status ON clothing_items(status);
    CREATE INDEX IF NOT EXISTS idx_outfits_user_id ON outfits(user_id);
    CREATE INDEX IF NOT EXISTS idx_wear_logs_user_date ON wear_logs(user_id, date);
    CREATE INDEX IF NOT EXISTS idx_ratings_outfit_id ON ratings(outfit_id);
    CREATE INDEX IF NOT EXISTS idx_comments_outfit_id ON comments(outfit_id);
    CREATE INDEX IF NOT EXISTS idx_trips_user_id ON trips(user_id);
    CREATE INDEX IF NOT EXISTS idx_password_reset_tokens_user_id ON password_reset_tokens(user_id);
    CREATE INDEX IF NOT EXISTS idx_server_logs_created_at ON server_logs(created_at);
    CREATE INDEX IF NOT EXISTS idx_server_logs_level ON server_logs(level);
  `);

  // Idempotent column migrations for existing databases
  const columnMigrations = [
    `ALTER TABLE users ADD COLUMN is_admin INTEGER NOT NULL DEFAULT 0;`,
    `ALTER TABLE clothing_items ADD COLUMN price REAL;`,
    `ALTER TABLE clothing_items ADD COLUMN purchase_date TEXT;`,
    `ALTER TABLE wear_logs ADD COLUMN event_tag TEXT;`,
    `ALTER TABLE wear_logs ADD COLUMN photo_url TEXT;`
  ];

  for (const sql of columnMigrations) {
    try {
      sqlite.exec(sql);
    } catch {
      // Column already exists in table, ignore duplicate column error
    }
  }

  // Make users.email nullable on existing databases that were created with NOT NULL
  const userColumns = sqlite.prepare(`PRAGMA table_info(users)`).all() as Array<{ name: string; notnull: number }>;
  const emailCol = userColumns.find((col) => col.name === 'email');
  if (emailCol && emailCol.notnull === 1) {
    sqlite.pragma('foreign_keys = OFF');
    const rebuildUsers = sqlite.transaction(() => {
      sqlite.exec(`
        CREATE TABLE users_new (
          id TEXT PRIMARY KEY,
          username TEXT NOT NULL UNIQUE,
          password_hash TEXT NOT NULL,
          display_name TEXT NOT NULL,
          email TEXT UNIQUE,
          is_admin INTEGER NOT NULL DEFAULT 0,
          location_city TEXT,
          location_lat REAL,
          location_lon REAL,
          created_at TEXT NOT NULL,
          updated_at TEXT NOT NULL
        );

        INSERT INTO users_new (
          id, username, password_hash, display_name, email, is_admin,
          location_city, location_lat, location_lon, created_at, updated_at
        )
        SELECT
          id, username, password_hash, display_name, email, COALESCE(is_admin, 0),
          location_city, location_lat, location_lon, created_at, updated_at
        FROM users;

        DROP TABLE users;
        ALTER TABLE users_new RENAME TO users;
      `);
    });
    rebuildUsers();
    sqlite.pragma('foreign_keys = ON');
  }

  // Ensure at least one admin exists if there are already users in the database
  const adminCountRow = sqlite.prepare(`SELECT COUNT(*) as count FROM users WHERE is_admin = 1`).get() as { count: number };
  if (adminCountRow.count === 0) {
    const firstUser = sqlite.prepare(`SELECT id FROM users ORDER BY created_at ASC LIMIT 1`).get() as { id: string } | undefined;
    if (firstUser) {
      sqlite.prepare(`UPDATE users SET is_admin = 1 WHERE id = ?`).run(firstUser.id);
    }
  }

  // Optional env-based admin bootstrap (ADMIN_USERNAMES=alice,bob)
  if (process.env.ADMIN_USERNAMES) {
    const usernames = process.env.ADMIN_USERNAMES.split(',').map((u) => u.trim()).filter(Boolean);
    const stmt = sqlite.prepare(`UPDATE users SET is_admin = 1 WHERE username = ?`);
    for (const username of usernames) {
      stmt.run(username);
    }
  }
}

// Run if called directly
if (process.argv[1]?.endsWith('migrate.ts')) {
  runMigrations();
  console.log('Database tables verified and migrated successfully.');
}
