import { z } from "zod";
import type { MemoryDraft } from "./types";

const momentImportSchema = z.object({
  location: z.string().trim().min(1, "缺少 location"),
  province: z.string().trim().default(""),
  country: z.string().trim().default("中国"),
  time: z.string().trim().default(""),
  moment: z.string().trim().default(""),
  emotions: z.array(z.string()).default([]),
  oneLine: z.string().trim().default(""),
  subjectiveEvaluation: z.string().trim().default(""),
  evaluationReason: z.string().trim().default("未记录"),
  selfState: z.string().trim().default(""),
  tags: z.array(z.string()).default([]),
});

export const AI_ORGANIZER_PROMPT = `你是“人生地图”的记忆整理助手，不是文学创作者。请严格分两步进行。

第一步：收到这段提示词后，不要输出 JSON，也不要解释规则，只回复下面这句话：
请用一整段文字，说说你想记录的地点、当时的心情、记得的画面、同行的人，以及为什么它让你印象深刻。不必整理，也不用写得完整，像聊天一样告诉我就好。

第二步：等我发来这段文字后，再把它忠实整理成下面结构的 JSON。只整理我说过的内容，不补写、不推测、不升华、不改成鸡汤。负面、矛盾、冷淡和不完整的表达必须原样保留。没有信息时使用空字符串、空数组，或在 evaluationReason 中写“未记录”。

请把 JSON 放进一个 json 代码块：
{
  "location": "城市或地点",
  "province": "省级地区；不知道则为空",
  "country": "国家；不知道则为空",
  "time": "原始时间表达",
  "moment": "用户描述的瞬间，忠实整理",
  "emotions": ["情绪"],
  "oneLine": "最能代表这一刻的一句话；优先使用用户原话",
  "subjectiveEvaluation": "用户的主观评价",
  "evaluationReason": "用户说过的原因；没说就写未记录",
  "selfState": "当时的身份或状态",
  "tags": ["标签"]
}

例如用户只说“我不喜欢辽宁”，必须保留“不喜欢”，原因写“未记录”，不得美化。

JSON 代码块之后，另起一行回复：
整理好了。请复制上面的完整代码，回到“人生地图”，粘贴到“AI 整理结果”框，再点击“一键导入到表单”。`;

function unwrapJson(value: string) {
  const trimmed = value.trim();
  const fenced = trimmed.match(/```(?:json)?\s*([\s\S]*?)\s*```/iu);
  return fenced?.[1] ?? trimmed;
}

export function parseAiMomentImport(value: string): MemoryDraft {
  let raw: unknown;
  try {
    raw = JSON.parse(unwrapJson(value));
  } catch {
    throw new Error("没有读到有效的 JSON，请把 AI 的完整结果粘贴进来。");
  }

  const parsed = momentImportSchema.safeParse(raw);
  if (!parsed.success) {
    throw new Error(parsed.error.issues[0]?.message || "AI 输出缺少必要字段。");
  }

  const data = parsed.data;
  return {
    city: data.location,
    province: data.province,
    country: data.country || "中国",
    dateLabel: data.time,
    story: data.moment,
    emotion: data.emotions.map((item) => item.trim()).filter(Boolean),
    oneLine: data.oneLine,
    title: data.oneLine,
    subjectiveEvaluation: data.subjectiveEvaluation,
    evaluationReason: data.evaluationReason,
    selfState: data.selfState,
    tags: data.tags.map((item) => item.trim()).filter(Boolean),
  };
}
