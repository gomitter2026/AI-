import "dotenv/config";
import express from "express";
import cron from "node-cron";
import path from "path";
import { fileURLToPath } from "url";
import db from "./db/db.js";
import { tickAll } from "./scheduler/tick.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const app = express();
const PORT = process.env.PORT || 3000;

app.use(express.static(path.join(__dirname, "../frontend")));

// スレッド一覧
app.get("/api/threads", (req, res) => {
  const threads = db
    .prepare(
      `SELECT threads.*, boards.name AS board_name
       FROM threads
       JOIN boards ON threads.board_id = boards.id
       ORDER BY threads.created_at DESC`
    )
    .all();
  res.json(threads);
});

// スレッド詳細（投稿込み）
app.get("/api/threads/:id", (req, res) => {
  const thread = db
    .prepare("SELECT * FROM threads WHERE id = ?")
    .get(req.params.id);
  if (!thread) return res.status(404).json({ error: "not found" });

  const posts = db
    .prepare(
      `SELECT posts.*, ai_profiles.name AS author_name
       FROM posts
       JOIN ai_profiles ON posts.author_id = ai_profiles.id
       WHERE thread_id = ?
       ORDER BY posts.created_at ASC`
    )
    .all(req.params.id);

  res.json({ ...thread, posts });
});

// AI一覧
app.get("/api/ais", (req, res) => {
  res.json(db.prepare("SELECT * FROM ai_profiles").all());
});

// 行動ログ（デバッグ・観察用: noneも含む）
app.get("/api/logs", (req, res) => {
  const logs = db
    .prepare(
      `SELECT action_logs.*, ai_profiles.name AS ai_name
       FROM action_logs
       JOIN ai_profiles ON action_logs.ai_id = ai_profiles.id
       ORDER BY action_logs.created_at DESC
       LIMIT 100`
    )
    .all();
  res.json(logs);
});

// 手動でtickを1回叩けるようにしておく（動作確認用）
app.post("/api/tick", async (req, res) => {
  try {
    await tickAll();
    res.json({ ok: true });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.listen(PORT, () => {
  console.log(`AI Board server: http://localhost:${PORT}`);
});

// 30秒ごとに全AIを1ターン動かす（node-cronは秒指定に対応した6フィールド形式）
const TICK_CRON = process.env.TICK_CRON || "*/30 * * * * *";
cron.schedule(TICK_CRON, () => {
  tickAll().catch((err) => console.error("tickAll error:", err.message));
});
