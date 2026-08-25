import assert from "node:assert/strict";
import test from "node:test";
import { AI_ORGANIZER_PROMPT, parseAiMomentImport } from "./ai-moment-import.ts";

test("asks for a natural-language memory before returning JSON", () => {
  assert.match(AI_ORGANIZER_PROMPT, /不要输出 JSON/u);
  assert.match(AI_ORGANIZER_PROMPT, /请用一整段文字/u);
  assert.match(AI_ORGANIZER_PROMPT, /等我发来这段文字后/u);
  assert.match(AI_ORGANIZER_PROMPT, /请复制上面的完整代码/u);
});

test("imports a fixed AI organizer result without rewriting negative opinions", () => {
  const draft = parseAiMomentImport(
    JSON.stringify({
      location: "辽宁",
      province: "辽宁省",
      country: "中国",
      time: "未记录",
      moment: "我不喜欢辽宁。",
      emotions: [],
      oneLine: "我不喜欢辽宁。",
      subjectiveEvaluation: "不喜欢",
      evaluationReason: "未记录",
      selfState: "",
      tags: [],
    }),
  );

  assert.equal(draft.story, "我不喜欢辽宁。");
  assert.equal(draft.subjectiveEvaluation, "不喜欢");
  assert.equal(draft.evaluationReason, "未记录");
});

test("accepts a JSON fenced result from common assistants", () => {
  const draft = parseAiMomentImport(`这是整理后的内容：
\`\`\`json
{"location":"广州","moment":"坐在海边。","oneLine":"很久没有说话。"}
\`\`\`
整理好了。请复制上面的完整代码，回到“人生地图”。`);
  assert.equal(draft.city, "广州");
  assert.equal(draft.oneLine, "很久没有说话。");
});

test("rejects prose that is not JSON", () => {
  assert.throws(() => parseAiMomentImport("这是整理后的记忆"), /有效的 JSON/u);
});
