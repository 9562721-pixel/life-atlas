import assert from "node:assert/strict";
import test from "node:test";
import { parseAiMomentImport } from "./ai-moment-import.ts";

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
  const draft = parseAiMomentImport(`\`\`\`json
{"location":"广州","moment":"坐在海边。","oneLine":"很久没有说话。"}
\`\`\``);
  assert.equal(draft.city, "广州");
  assert.equal(draft.oneLine, "很久没有说话。");
});

test("rejects prose that is not JSON", () => {
  assert.throws(() => parseAiMomentImport("这是整理后的记忆"), /有效的 JSON/u);
});
