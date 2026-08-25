import { useEffect, useState } from "react";
import { Check, Copy, Image as ImageIcon, Sparkle, Trash, X } from "@phosphor-icons/react";
import type { Memory, MemoryDraft } from "@/data/types";
import { AI_ORGANIZER_PROMPT, parseAiMomentImport } from "@/data/ai-moment-import";
import { shortProvinceName } from "@/data/place";
import { rinkoReshoot } from "@/lib/rinko-reshoot";
import { preparePhoto } from "@/lib/prepare-photo";

const CITY_PRESETS: Record<string, { province: string; lat: number; lng: number }> = {
  广州: { province: "广东省", lat: 23.1291, lng: 113.2644 },
  北京: { province: "北京市", lat: 39.9042, lng: 116.4074 },
  大理: { province: "云南省", lat: 25.6065, lng: 100.2676 },
  哈尔滨: { province: "黑龙江省", lat: 45.8038, lng: 126.5349 },
  上海: { province: "上海市", lat: 31.2304, lng: 121.4737 },
  成都: { province: "四川省", lat: 30.5728, lng: 104.0668 },
  杭州: { province: "浙江省", lat: 30.2741, lng: 120.1551 },
};

const EMPTY_MEMORY: MemoryDraft = {
  city: "",
  province: "",
  country: "中国",
  lat: 35,
  lng: 104,
  date: "",
  dateLabel: "",
  title: "",
  oneLine: "",
  chapter: "",
  story: "",
  reflection: "",
  subjectiveEvaluation: "",
  evaluationReason: "",
  selfState: "",
  tags: [],
  people: [],
  emotion: [],
  cover: "",
};

const TUTORIAL_AI_RESULT = JSON.stringify(
  {
    location: "杭州",
    province: "浙江省",
    country: "中国",
    time: "2024年秋",
    moment: "午后的风从湖边吹过来，我们没有赶路，只沿着树影慢慢走。",
    emotions: ["平静", "松弛"],
    oneLine: "那天下午，我们终于慢了下来。",
    subjectiveEvaluation: "想再回来",
    evaluationReason: "那一刻没有需要赶着完成的事",
    selfState: "刚结束一段忙碌的工作",
    tags: ["午后", "散步"],
  },
  null,
  2,
);

const listToText = (value?: string[]) => (value || []).join("、");
const textToList = (value: string) =>
  value
    .split(/[、,，]/u)
    .map((item) => item.trim())
    .filter(Boolean);

type MemoryEditorProps = {
  initialMemory?: Memory | MemoryDraft;
  onClose: () => void;
  onSave: (memory: MemoryDraft) => Promise<void>;
  onDelete: (id: string) => void | Promise<void>;
  tutorial?: boolean;
};

export function MemoryEditor({
  initialMemory,
  onClose,
  onSave,
  onDelete,
  tutorial = false,
}: MemoryEditorProps) {
  const [form, setForm] = useState<MemoryDraft>(EMPTY_MEMORY);
  const [saving, setSaving] = useState(false);
  const [reshooting, setReshooting] = useState(false);
  const [reshot, setReshot] = useState(false);
  const [aiResult, setAiResult] = useState("");
  const [aiError, setAiError] = useState("");
  const [promptCopied, setPromptCopied] = useState(false);
  const isEditing = Boolean(initialMemory?.id);

  useEffect(() => {
    setForm(initialMemory ? { ...EMPTY_MEMORY, ...initialMemory } : EMPTY_MEMORY);
    setReshot(false);
    setAiResult("");
    setAiError("");
    setPromptCopied(false);
  }, [initialMemory]);

  const update = <K extends keyof MemoryDraft>(key: K, value: MemoryDraft[K]) => {
    setForm((current) => ({ ...current, [key]: value }));
  };

  const handleCityChange = (city: string) => {
    const preset = CITY_PRESETS[city];
    setForm((current) => ({
      ...current,
      city,
      province: preset?.province || current.province,
      lat: preset?.lat ?? current.lat,
      lng: preset?.lng ?? current.lng,
    }));
  };

  const handleImage = (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (!file) return;
    void preparePhoto(file)
      .then(({ original, display }) => {
        update("coverOriginal", original);
        update("cover", display);
        setReshooting(true);
        return rinkoReshoot(original).then((print) => {
          update("cover", print);
          setReshot(true);
        });
      })
      .finally(() => setReshooting(false));
  };

  const handleSubmit = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const province = (form.province ?? "").trim();
    const city = form.city.trim() || shortProvinceName(province);
    const oneLine =
      form.oneLine?.trim() ||
      form.title.trim() ||
      form.story?.trim().split("\n")[0] ||
      `${city}的瞬间`;
    if (!province || !city) return;
    setSaving(true);
    await onSave({ ...form, province, city, title: oneLine, oneLine });
    setSaving(false);
  };

  const copyOrganizerPrompt = async () => {
    try {
      await navigator.clipboard.writeText(AI_ORGANIZER_PROMPT);
      setPromptCopied(true);
    } catch {
      setAiError("浏览器没能复制。请手动选中提示词后复制。");
    }
  };

  const importAiResult = (value = aiResult) => {
    try {
      const imported = parseAiMomentImport(value);
      const preset = CITY_PRESETS[imported.city];
      setForm((current) => ({
        ...current,
        ...imported,
        province: imported.province || preset?.province || current.province,
        lat: preset?.lat ?? current.lat,
        lng: preset?.lng ?? current.lng,
      }));
      setAiError("");
    } catch (error) {
      setAiError(error instanceof Error ? error.message : "这份结果还不能导入。");
    }
  };

  return (
    <div className="dialog-backdrop" role="presentation" onMouseDown={onClose}>
      <section
        className="editor-dialog"
        role="dialog"
        aria-modal="true"
        aria-labelledby="editor-title"
        onMouseDown={(event) => event.stopPropagation()}
      >
        <header className="dialog-header">
          <div>
            <p className="eyebrow">
              {tutorial ? "第一次打开 · 02" : isEditing ? "把这一页再看一遍" : "留下一页"}
            </p>
            <h2 id="editor-title">
              {tutorial
                ? "试着完成第一篇"
                : form.province
                  ? shortProvinceName(form.province)
                  : "从哪里开始"}
            </h2>
          </div>
          <button className="icon-button" type="button" onClick={onClose} aria-label="关闭编辑器">
            <X size={22} weight="light" />
          </button>
        </header>
        <form className="memory-form" onSubmit={handleSubmit}>
          {tutorial ? (
            <p className="tutorial-normal-flow">
              先按平常的方式写：选地方，记下那个画面，再留一句自己的话。写到“原因”，普通流程就完成了。
            </p>
          ) : null}
          <div className="form-row form-row--two">
            <label>
              <span>地方</span>
              <input
                list="city-presets"
                value={form.city}
                onChange={(event) => handleCityChange(event.target.value)}
                placeholder="一座城，或一个更小的名字"
                required={false}
              />
              <datalist id="city-presets">
                {Object.keys(CITY_PRESETS).map((city) => (
                  <option value={city} key={city} />
                ))}
              </datalist>
            </label>
            <label>
              <span>省</span>
              <input
                value={form.province}
                onChange={(event) => update("province", event.target.value)}
                placeholder="纸上的那一块"
                required
              />
            </label>
          </div>
          <label>
            <span>那时</span>
            <input
              value={form.dateLabel}
              onChange={(event) => update("dateLabel", event.target.value)}
              placeholder="比如：那年夏天"
            />
          </label>
          <label>
            <span>瞬 · 那个画面</span>
            <textarea
              value={form.story}
              onChange={(event) => update("story", event.target.value)}
              placeholder="气味、脚步、那一阵冷或热。不用写完整。"
              rows={5}
            />
          </label>
          <div className="form-row form-row--two">
            <label>
              <span>一句话</span>
              <input
                value={form.oneLine}
                onChange={(event) => update("oneLine", event.target.value)}
                placeholder="最接近当时的原话"
              />
            </label>
            <label>
              <span>当时的自己</span>
              <input
                value={form.selfState}
                onChange={(event) => update("selfState", event.target.value)}
                placeholder="身份、状态，也可以不写"
              />
            </label>
          </div>
          <div className="form-row form-row--two">
            <label>
              <span>我的评价</span>
              <input
                value={form.subjectiveEvaluation}
                onChange={(event) => update("subjectiveEvaluation", event.target.value)}
                placeholder="喜欢、不喜欢、85分，都可以"
              />
            </label>
            <label>
              <span>原因</span>
              <input
                value={form.evaluationReason}
                onChange={(event) => update("evaluationReason", event.target.value)}
                placeholder="没说过，就留空"
              />
            </label>
          </div>
          {!isEditing && (
            <details className="organizer-import organizer-import--try">
              <summary>
                <span>
                  <Sparkle size={16} weight="light" />
                  {tutorial ? "想更快一点？试试 AI 一键整理" : "让自己的 AI 帮我整理"}
                </span>
                <small>{tutorial ? "尝鲜 · 可跳过" : "可选"}</small>
              </summary>
              <div className="organizer-import__body">
                <p className="organizer-import__tutorial-note">
                  把提示词发给你常用的 AI（例如豆包、元宝等），它只负责整理，不限制你使用哪一种。
                </p>
                {tutorial ? (
                  <ol className="organizer-import__walkthrough">
                    <li>
                      <strong>复制提示词，发给 AI</strong>
                      <span>AI 不会立刻给出代码，而会先用一句人话请你讲讲这段回忆。</span>
                    </li>
                    <li>
                      <strong>用一整段话回答</strong>
                      <span>地点、心情、画面和同行的人，想到什么就说什么，不必整理。</span>
                    </li>
                    <li>
                      <strong>复制 AI 整理好的完整代码</strong>
                      <span>它会在代码后明确提醒你复制，再回到这里粘贴并导入。</span>
                    </li>
                  </ol>
                ) : null}
                {tutorial ? (
                  <div className="organizer-import__conversation" aria-label="AI 对话示意">
                    <p>
                      <strong>AI 会先问</strong>
                      请用一整段文字，说说你想记录的地点、当时的心情、记得的画面、同行的人，以及为什么它让你印象深刻。
                    </p>
                    <p>
                      <strong>整理完成后会提醒</strong>
                      请复制上面的完整代码，回到“人生地图”，粘贴到“AI 整理结果”框。
                    </p>
                  </div>
                ) : null}
                <button
                  className="secondary-button"
                  type="button"
                  onClick={() => void copyOrganizerPrompt()}
                >
                  <Copy size={15} weight="light" />
                  {promptCopied ? "提示词已复制" : "复制整理提示词"}
                </button>
                {tutorial && !aiResult ? (
                  <button
                    className="secondary-button organizer-import__example"
                    type="button"
                    onClick={() => setAiResult(TUTORIAL_AI_RESULT)}
                  >
                    放入一份示例整理结果
                  </button>
                ) : null}
                <textarea
                  value={aiResult}
                  onChange={(event) => setAiResult(event.target.value)}
                  placeholder="粘贴 AI 返回的完整代码"
                  rows={5}
                  aria-label="AI 整理结果"
                />
                {aiError ? (
                  <p className="organizer-import__error" role="alert">
                    {aiError}
                  </p>
                ) : null}
                <button
                  className="secondary-button"
                  type="button"
                  onClick={() => importAiResult()}
                  disabled={!aiResult.trim()}
                >
                  一键导入到表单
                </button>
                <p className="organizer-import__disclaimer">
                  {tutorial
                    ? "导入只会填写上面的表单；只有点击“收下这一页”才会写入你的档案。"
                    : "导入后仍可逐项修改，只有点击“收下这一页”才会保存。"}
                </p>
              </div>
            </details>
          )}
          <div className="photo-picker">
            {form.cover ? (
              <img src={form.cover} alt="待保存的贴图" className="photo-picker__print" />
            ) : (
              <ImageIcon size={28} weight="light" />
            )}
            <div className="photo-picker__copy">
              <label className="secondary-button">
                {form.cover ? "换一张" : "放进一张照片"}
                <input type="file" accept="image/*" onChange={handleImage} disabled={reshooting} />
              </label>
              <p>
                {reshooting
                  ? "纸上正在显影…"
                  : reshot
                    ? "已经留下一张。"
                    : "原图会收着，纸上用淡的那张。"}
              </p>
            </div>
          </div>
          <details className="advanced-fields">
            <summary>还可以记下的</summary>
            <div className="form-row form-row--two">
              <label>
                <span>同行的人</span>
                <input
                  value={listToText(form.people)}
                  onChange={(event) => update("people", textToList(event.target.value))}
                  placeholder="用顿号分开"
                />
              </label>
              <label>
                <span>情绪</span>
                <input
                  value={listToText(form.emotion)}
                  onChange={(event) => update("emotion", textToList(event.target.value))}
                  placeholder="也可以不写"
                />
              </label>
            </div>
            <label>
              <span>标签</span>
              <input
                value={listToText(form.tags)}
                onChange={(event) => update("tags", textToList(event.target.value))}
                placeholder="第一次、海边、离开"
              />
            </label>
            <label>
              <span>日期</span>
              <input
                type="month"
                value={form.date}
                onChange={(event) => update("date", event.target.value)}
              />
            </label>
          </details>
          <footer className="dialog-actions">
            {isEditing && initialMemory?.id && (
              <button
                className="danger-button"
                type="button"
                onClick={() => onDelete(initialMemory.id!)}
              >
                <Trash size={17} weight="light" />
                拿掉
              </button>
            )}
            <span className="dialog-actions__spacer" />
            <button className="secondary-button" type="button" onClick={onClose}>
              稍后再写
            </button>
            <button className="save-button" type="submit" disabled={saving || reshooting}>
              <Check size={18} weight="bold" />
              {saving ? "正在收下这一页" : "收下这一页"}
            </button>
          </footer>
        </form>
      </section>
    </div>
  );
}
