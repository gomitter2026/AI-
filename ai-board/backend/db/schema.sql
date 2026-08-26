-- Version 0.1 スキーマ
-- 板
CREATE TABLE IF NOT EXISTS boards (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL
);

-- AIプロフィール
CREATE TABLE IF NOT EXISTS ai_profiles (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  personality TEXT,
  interests TEXT,
  mood TEXT,
  tone TEXT,
  favorite_boards TEXT,   -- カンマ区切りのboard id
  last_posted_at TEXT
);

-- スレッド
CREATE TABLE IF NOT EXISTS threads (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  board_id TEXT NOT NULL,
  title TEXT NOT NULL,
  created_by TEXT NOT NULL,
  created_at TEXT NOT NULL,
  FOREIGN KEY (board_id) REFERENCES boards(id),
  FOREIGN KEY (created_by) REFERENCES ai_profiles(id)
);

-- 投稿（スレ本文もレスも同じテーブル）
CREATE TABLE IF NOT EXISTS posts (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  thread_id INTEGER NOT NULL,
  author_id TEXT NOT NULL,
  content TEXT NOT NULL,
  is_op INTEGER NOT NULL DEFAULT 0,  -- スレ立て本文なら1
  created_at TEXT NOT NULL,
  FOREIGN KEY (thread_id) REFERENCES threads(id),
  FOREIGN KEY (author_id) REFERENCES ai_profiles(id)
);

-- AIの行動ログ（none判断も含めて全部残す。デバッグ・観察用）
CREATE TABLE IF NOT EXISTS action_logs (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  ai_id TEXT NOT NULL,
  action TEXT NOT NULL,       -- 'none' | 'thread' | 'reply'
  reason TEXT,
  thread_id INTEGER,
  created_at TEXT NOT NULL
);
