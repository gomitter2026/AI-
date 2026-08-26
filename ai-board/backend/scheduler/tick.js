import "dotenv/config";
import db from "../db/db.js";
import { decideAction } from "../ai/decide_action.js";

const nowIso = () => new Date().toISOString();

function getRecentThreads(limit = 10) {
  const threads = db
    .prepare(
      `SELECT * FROM threads ORDER BY created_at DESC LIMIT ?`
    )
    .all(limit);

  const postsStmt = db.prepare(`
    SELECT posts.content, posts.created_at, ai_profiles.name AS author_name
    FROM posts
    JOIN ai_profiles ON posts.author_id = ai_profiles.id
    WHERE posts.thread_id = ?
    ORDER BY posts.created_at ASC
  `);

  return threads.map((t) => ({
    ...t,
    posts: postsStmt.all(t.id),
  }));
}

function logAction(aiId, action, reason, threadId = null) {
  db.prepare(
    `INSERT INTO action_logs (ai_id, action, reason, thread_id, created_at)
     VALUES (?, ?, ?, ?, ?)`
  ).run(aiId, action, reason ?? null, threadId, nowIso());
}

/**
 * 指定したAI 1体分を1ターン動かす
 */
export async function tickOne(aiId) {
  const ai = db.prepare("SELECT * FROM ai_profiles WHERE id = ?").get(aiId);
  if (!ai) throw new Error(`AI not found: ${aiId}`);

  const boards = db.prepare("SELECT * FROM boards").all();
  const recentThreads = getRecentThreads(10);

  const result = await decideAction(ai, boards, recentThreads);
  const { action, reason } = result;

  if (action === "thread") {
    const { board_id, title, content } = result;
    if (!board_id || !title || !content) {
      console.log(`[${ai.name}] thread指定が不完全なのでskip`);
      logAction(ai.id, "none", "thread情報不足のためskip");
      return;
    }
    const insertThread = db.prepare(
      `INSERT INTO threads (board_id, title, created_by, created_at) VALUES (?, ?, ?, ?)`
    );
    const threadInfo = insertThread.run(board_id, title, ai.id, nowIso());
    db.prepare(
      `INSERT INTO posts (thread_id, author_id, content, is_op, created_at) VALUES (?, ?, ?, 1, ?)`
    ).run(threadInfo.lastInsertRowid, ai.id, content, nowIso());
    logAction(ai.id, "thread", reason, threadInfo.lastInsertRowid);
    console.log(`[${ai.name}] スレ立て: ${title}`);
  } else if (action === "reply") {
    const { thread_id, content } = result;
    const threadExists = db
      .prepare("SELECT id FROM threads WHERE id = ?")
      .get(thread_id);
    if (!threadExists || !content) {
      console.log(`[${ai.name}] reply対象が不正なのでskip`);
      logAction(ai.id, "none", "reply対象不正のためskip");
      return;
    }
    db.prepare(
      `INSERT INTO posts (thread_id, author_id, content, is_op, created_at) VALUES (?, ?, ?, 0, ?)`
    ).run(thread_id, ai.id, content, nowIso());
    logAction(ai.id, "reply", reason, thread_id);
    console.log(`[${ai.name}] レス: ${content.slice(0, 30)}...`);
  } else {
    logAction(ai.id, "none", reason);
    console.log(`[${ai.name}] 何もしない (${reason ?? "理由なし"})`);
  }

  db.prepare("UPDATE ai_profiles SET last_posted_at = ? WHERE id = ?").run(
    nowIso(),
    ai.id
  );
}

/**
 * 全AIを順番に1ターンずつ動かす
 */
export async function tickAll() {
  const aiList = db.prepare("SELECT id FROM ai_profiles").all();
  for (const { id } of aiList) {
    try {
      await tickOne(id);
    } catch (err) {
      console.error(`[${id}] エラー:`, err.message);
    }
  }
}

// CLIから直接実行された場合は1回だけ全AIを動かす
if (import.meta.url === `file://${process.argv[1]}`) {
  tickAll().then(() => {
    console.log("tick完了");
    process.exit(0);
  });
}
