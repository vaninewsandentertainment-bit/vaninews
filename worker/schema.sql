PRAGMA foreign_keys = ON;

CREATE TABLE IF NOT EXISTS admins (
  id TEXT PRIMARY KEY,
  username TEXT NOT NULL UNIQUE,
  password_hash TEXT NOT NULL,
  salt TEXT NOT NULL,
  role TEXT NOT NULL DEFAULT 'admin',
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS categories (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL UNIQUE,
  slug TEXT NOT NULL UNIQUE,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS news (
  id TEXT PRIMARY KEY,
  title TEXT NOT NULL,
  slug TEXT NOT NULL UNIQUE,
  excerpt TEXT NOT NULL DEFAULT '',
  content TEXT NOT NULL,
  category_id TEXT,
  category_name TEXT NOT NULL DEFAULT 'उत्तराखंड',
  cover_image TEXT NOT NULL DEFAULT '',
  author TEXT NOT NULL DEFAULT 'VANI NEWS',
  status TEXT NOT NULL DEFAULT 'draft' CHECK(status IN ('draft','published')),
  featured INTEGER NOT NULL DEFAULT 0,
  views INTEGER NOT NULL DEFAULT 0,
  published_at TEXT,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY(category_id) REFERENCES categories(id)
);

CREATE TABLE IF NOT EXISTS page_views (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  news_id TEXT,
  visitor_hash TEXT NOT NULL,
  viewed_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY(news_id) REFERENCES news(id)
);

CREATE INDEX IF NOT EXISTS idx_news_status_date ON news(status, published_at);
CREATE INDEX IF NOT EXISTS idx_news_category ON news(category_name);
CREATE INDEX IF NOT EXISTS idx_views_news_date ON page_views(news_id, viewed_at);

INSERT OR IGNORE INTO categories(id,name,slug) VALUES
('cat-uttarakhand','उत्तराखंड','uttarakhand'),
('cat-national','देश','national'),
('cat-politics','राजनीति','politics'),
('cat-jobs','रोजगार','jobs'),
('cat-education','शिक्षा','education'),
('cat-business','व्यापार','business'),
('cat-sports','खेल','sports'),
('cat-entertainment','मनोरंजन','entertainment');
