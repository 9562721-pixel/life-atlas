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
  const [aiProvider, setAiProvider] = useState<"豆包" | "元宝">("豆包");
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

  const importTutorialExample = () => {
    setAiResult(TUTORIAL_AI_RESULT);
    importAiResult(TUTORIAL_AI_RESULT);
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
          {!isEditing && (
            <details className="organizer-import" open={tutorial || undefined}>
              <summary>
                <span>
                  <Sparkle size={16} weight="light" />
                  {tutorial ? "先看一次 AI 引导与一键导入" : "让自己的 AI 帮我整理"}
                </span>
                <small>只整理，不美化</small>
              </summary>
              <div className="organizer-import__body">
                {tutorial ? (
                  <>
                    <p className="organizer-import__tutorial-note">
                      选择一个常用助手，把零散记忆说给它。这里仅做流程示意，不会连接外部服务。
                    </p>
                    <div className="organizer-import__providers" aria-label="AI 助手示意">
                      {(["豆包", "元宝"] as const).map((provider) => (
                        <button
                          key={provider}
                          type="button"
                          className={aiProvider === provider ? "is-selected" : undefined}
                          aria-pressed={aiProvider === provider}
                          onClick={() => setAiProvider(provider)}
                        >
                          <strong>{provider}</strong>
                          <span>{aiProvider === provider ? "正在示意" : "查看示意"}</span>
                        </button>
                      ))}
                    </div>
                    <div className="organizer-import__conversation">
                      <p>
                        <strong>你</strong>
                        杭州，秋天。忙完一阵以后和朋友沿湖散步，风很轻，终于不着急了。
                      </p>
                      <p>
                        <strong>{aiProvider}</strong>
                        我会只整理你说过的地点、时间、画面与感受，不补写。确认后可一键带入表单。
                      </p>
                    </div>
                    <button
                      className="primary-action organizer-import__example"
                      type="button"
                      onClick={importTutorialExample}
                    >
                      一键导入示例
                    </button>
                    <p className="organizer-import__disclaimer">
                      示例只会填入当前表单；只有点击“收下这一页”才会写入你的档案。
                    </p>
                  </>
                ) : (
                  <p>把提示词复制给豆包或元宝，再把它返回的 JSON 粘贴回来。</p>
                )}
                <button
                  className="secondary-button"
                  type="button"
                  onClick={() => void copyOrganizerPrompt()}
                >
                  <Copy size={15} weight="light" />
                  {promptCopied ? "提示词已复制" : "复制整理提示词"}
                </button>
                {!tutorial ? (
                  <textarea
                    value={aiResult}
                    onChange={(event) => setAiResult(event.target.value)}
                    placeholder="粘贴 AI 返回的 JSON"
                    rows={5}
                    aria-label="AI 整理结果"
                  />
                ) : null}
                {aiError ? (
                  <p className="organizer-import__error" role="alert">
                    {aiError}
                  </p>
                ) : null}
                {!tutorial ? (
                  <button
                    className="secondary-button"
                    type="button"
                    onClick={() => importAiResult()}
                    disabled={!aiResult.trim()}
                  >
                    导入并保留原话
                  </button>
                ) : null}
              </div>
            </details>
          )}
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
