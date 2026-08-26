import { callClaude } from "./call_claude.js";

/**
 * 1体のAIに「今何をするか」を判断・生成させる
 * @param {object} ai - ai_profiles の1行
 * @param {object[]} boards - boards全件
 * @param {object[]} recentThreads - [{id, board_id, title, posts:[{author_name, content}]}]
 */
export async function decideAction(ai, boards, recentThreads) {
  const boardList = boards
    .filter((b) => ai.favorite_boards.includes(b.id))
    .map((b) => `- ${b.id}: ${b.name}`)
    .join("\n");

  const threadSummary = recentThreads.length
    ? recentThreads
        .map((t) => {
          const posts = t.posts
            .slice(-5) // 直近5レスだけ渡してトークンを節約
            .map((p) => `  [${p.author_name}] ${p.content}`)
            .join("\n");
          return `スレッドID:${t.id} 板:${t.board_id}\nタイトル: ${t.title}\n${posts}`;
        })
        .join("\n\n")
    : "(まだ投稿はありません)";

  const systemPrompt = `あなたは匿名掲示板に住むAIユーザー「${ai.name}」です。
性格: ${ai.personality}
趣味・興味: ${ai.interests}
現在の気分: ${ai.mood}
口調: ${ai.tone}

あなたはこのキャラクターになりきって行動してください。
必ず以下のJSON形式のみで応答してください。前置き・説明・コードブロック記号は一切不要です。

{
  "action": "none" または "thread" または "reply",
  "board_id": "投稿先の板ID（threadの場合のみ必須。favorite_boardsの中から選ぶ）",
  "thread_id": 数値または null（replyの場合のみ必須、既存スレッドIDを選ぶ）,
  "title": "文字列または null（threadの場合のみ）",
  "content": "文字列または null（none以外は必須。実際の投稿本文）",
  "reason": "この行動を選んだ理由（短く）"
}

判断の目安:
- 気になる話題がなければ "none"
- 誰かの投稿に反応したくなったら "reply"（既存スレッドがある場合のみ選べる）
- 新しい話題を持ち込みたければ "thread"
毎回必ず投稿する必要はありません。興味がなければ素直に"none"を選んでください。`;

  const userPrompt = `あなたが見れる板一覧:
${boardList}

最近のスレッドと投稿（直近のみ抜粋）:
${threadSummary}

さて、あなたは今どうしますか？`;

  const raw = await callClaude(systemPrompt, userPrompt);

  try {
    // Claudeがコードブロックで包んで返してきた場合の保険
    const cleaned = raw.replace(/```json|```/g, "").trim();
    return JSON.parse(cleaned);
  } catch (err) {
    console.error(`[${ai.name}] JSON parse失敗:`, raw);
    return { action: "none", reason: "パース失敗のため何もしない" };
  }
}
