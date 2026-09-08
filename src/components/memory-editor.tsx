import { useDialogFocus } from "./use-dialog-focus";
import { useEffect, useRef, useState } from "react";
import { Check, Copy, Image as ImageIcon, Sparkle, Trash, X } from "@phosphor-icons/react";
import type { Memory, MemoryDraft } from "@/data/types";
import { AI_ORGANIZER_PROMPT, parseAiMomentImport } from "@/data/ai-moment-import";
import {
  CHINA_PROVINCES,
  citiesForProvince,
  findCity,
  findProvince,
  resolvePlaceLocation,
} from "@/data/china-administrative-divisions";
import { shortProvinceName } from "@/data/place";
import { rinkoReshoot } from "@/lib/rinko-reshoot";
import { preparePhoto } from "@/lib/prepare-photo";

const EMPTY_MEMORY: MemoryDraft = {
  city: "",
  cityCode: "",
  province: "",
  provinceCode: "",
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
  const initialForm = useRef("");
  const [discarding, setDiscarding] = useState(false);
  const [saving, setSaving] = useState(false);
  const [reshooting, setReshooting] = useState(false);
  const [reshot, setReshot] = useState(false);
  const [aiResult, setAiResult] = useState("");
  const [aiError, setAiError] = useState("");
  const [locationError, setLocationError] = useState("");
  const [contentError, setContentError] = useState("");
  const [promptCopied, setPromptCopied] = useState(false);
  const isEditing = Boolean(initialMemory?.id);

  useEffect(() => {
    const next = initialMemory ? { ...EMPTY_MEMORY, ...initialMemory } : EMPTY_MEMORY;
    const location = resolvePlaceLocation(next);
    const province = findProvince(next.province, next.provinceCode);
    const resolved = location
      ? { ...next, ...location }
      : province
        ? { ...next, province: province.name, provinceCode: province.code }
        : next;
    initialForm.current = JSON.stringify(resolved);
    setForm(resolved);
    setDiscarding(false);
    setReshot(false);
    setAiResult("");
    setAiError("");
    setLocationError("");
    setContentError("");
    setPromptCopied(false);
  }, [initialMemory]);

  const requestClose = () => {
    if (saving || reshooting) return;
    if (JSON.stringify(form) !== initialForm.current) setDiscarding(true);
    else onClose();
  };
  const dialogRef = useDialogFocus(requestClose);

  const update = <K extends keyof MemoryDraft>(key: K, value: MemoryDraft[K]) => {
    setForm((current) => ({ ...current, [key]: value }));
  };

  const handleProvinceChange = (provinceCode: string) => {
    const province = findProvince(undefined, provinceCode);
    setForm((current) => ({
      ...current,
      provinceCode: province?.code || "",
      province: province?.name || "",
      cityCode: "",
      city: "",
      lat: province?.lat ?? current.lat,
      lng: province?.lng ?? current.lng,
    }));
    setLocationError("");
  };

  const handleCityChange = (cityCode: string) => {
    if (!cityCode) {
      const province = findProvince(undefined, form.provinceCode);
      setForm((current) => ({
        ...current,
        cityCode: "",
        city: "",
        lat: province?.lat ?? current.lat,
        lng: province?.lng ?? current.lng,
      }));
      setLocationError("");
      return;
    }
    const city = findCity(form.provinceCode || "", undefined, cityCode);
    setForm((current) => ({
      ...current,
      cityCode: city?.code || "",
      city: city?.name || "",
      lat: city?.lat ?? current.lat,
      lng: city?.lng ?? current.lng,
    }));
    setLocationError("");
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
    const location = resolvePlaceLocation(form);
    if (!location) {
      setLocationError("请先选择一个省。市可以以后再补。");
      return;
    }
    if (!form.story?.trim() && !form.oneLine?.trim()) {
      setContentError("请至少写下一句话，再保存这一页");
      return;
    }
    const placeName = location.city || shortProvinceName(location.province);
    const oneLine =
      form.oneLine?.trim() ||
      form.title.trim() ||
      form.story?.trim().split("\n")[0] ||
      `${placeName}的瞬间`;
    setSaving(true);
    try {
      await onSave({ ...form, ...location, city: location.city || placeName, title: oneLine, oneLine });
    } finally {
      setSaving(false);
    }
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
      const location = resolvePlaceLocation(imported);
      setForm((current) => ({
        ...current,
        ...imported,
        ...(location || {
          province: "",
          provinceCode: "",
          city: "",
          cityCode: "",
        }),
      }));
      setAiError(location ? "" : "文字内容已经导入，但地点没有自动写入。请在下方重新选择省和市。");
      setLocationError(location ? "" : "请确认 AI 内容对应的省和市");
    } catch (error) {
      setAiError(error instanceof Error ? error.message : "这份结果还不能导入。");
    }
  };

  const cityOptions = citiesForProvince(form.provinceCode || "");
  const basicRouteReady = Boolean(
    resolvePlaceLocation(form) && (form.story?.trim() || form.oneLine?.trim()),
  );

  const organizerCard = !isEditing ? (
    <details
      className={`organizer-import organizer-import--try ${basicRouteReady ? "is-ready" : "is-waiting"}`}
    >
      <summary>
        <span>
          <Sparkle size={16} weight="light" />
          {basicRouteReady
            ? "基础记录已经写好，可以让 AI 帮你整理"
            : "先写基础记录，再试试 AI 整理"}
        </span>
        <small>{basicRouteReady ? "尝鲜 · 可跳过" : "第二条路线"}</small>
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
          rows={3}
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
            ? "导入只会填写下面的表单；只有点击“保存这一页”才会写入你的档案。"
            : "导入后仍可逐项修改，只有点击“保存这一页”才会保存。"}
        </p>
      </div>
    </details>
  ) : null;

  return (
    <div className="dialog-backdrop" role="presentation" onMouseDown={requestClose}>
      <section
        ref={dialogRef}
        className="editor-dialog"
        role="dialog"
        aria-modal="true"
        aria-labelledby="editor-title"
        onMouseDown={(event) => event.stopPropagation()}
      >
        <header className="dialog-header">
          <div>
            <p className="eyebrow">
              {tutorial ? "第一页" : isEditing ? "把这一页再看一遍" : "写下一页"}
            </p>
            <h2 id="editor-title">
              {tutorial
                ? "先留下一句话"
                : form.province
                  ? shortProvinceName(form.province)
                  : "从哪里开始"}
            </h2>
          </div>
          <button className="icon-button" type="button" onClick={requestClose} aria-label="关闭编辑器">
            <X size={22} weight="light" />
          </button>
        </header>
        <form className="memory-form" onSubmit={handleSubmit}>
          {tutorial ? (
            <p className="tutorial-normal-flow">
              选一个省，写下当时的一句话，就可以保存。市、照片和其他细节以后再补。
            </p>
          ) : null}
          <div className="form-row form-row--two">
            <label>
              <span>省</span>
              <select
                value={form.provinceCode || ""}
                onChange={(event) => handleProvinceChange(event.target.value)}
                required
              >
                <option value="">请先选择省</option>
                {CHINA_PROVINCES.map((province) => (
                  <option value={province.code} key={province.code}>
                    {province.name}
                  </option>
                ))}
              </select>
            </label>
            <label>
              <span>市（可后补）</span>
              <select
                value={form.cityCode || ""}
                onChange={(event) => handleCityChange(event.target.value)}
                disabled={!form.provinceCode}
              >
                <option value="">
                  {form.provinceCode ? "暂时只记到省" : "先选省"}
                </option>
                {cityOptions.map((city) => (
                  <option value={city.code} key={city.code}>
                    {city.name}
                  </option>
                ))}
              </select>
            </label>
          </div>
          {locationError ? (
            <p className="location-field-error" role="alert">
              {locationError}
            </p>
          ) : null}
          <label>
            <span>那时</span>
            <input
              value={form.dateLabel}
              onChange={(event) => update("dateLabel", event.target.value)}
              placeholder="比如：那年夏天"
            />
          </label>
          <label>
            <span>那一句话</span>
            <textarea
              value={form.oneLine}
              onChange={(event) => {
                update("oneLine", event.target.value);
                if (event.target.value.trim()) setContentError("");
              }}
              placeholder="最接近当时的原话。一句就够。"
              rows={2}
            />
          </label>
          <label>
            <span>记得的画面</span>
            <textarea
              value={form.story}
              onChange={(event) => {
                update("story", event.target.value);
                if (event.target.value.trim()) setContentError("");
              }}
              placeholder="气味、脚步、那一阵冷或热。也可以先空着。"
              rows={tutorial ? 2 : 3}
            />
          </label>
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
                    : "原图会保留，阅读时呈现原本的色彩。"}
              </p>
            </div>
          </div>
          <details className="advanced-fields">
            <summary>更多细节 · 选填</summary>
          <div className="form-row form-row--two">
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
          {organizerCard}
          {contentError ? <p className="location-field-error" role="alert">{contentError}</p> : null}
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
            {discarding ? (
              <div className="discard-notice" role="alert">
                <span>这次修改还没有保存。</span>
                <button type="button" className="secondary-button" onClick={() => setDiscarding(false)}>继续写</button>
                <button type="button" className="danger-button" onClick={onClose}>放弃修改</button>
              </div>
            ) : null}
            <span className="dialog-actions__spacer" />
            <button className="secondary-button" type="button" onClick={requestClose}>
              取消
            </button>
            <button className="save-button" type="submit" disabled={saving || reshooting}>
              <Check size={18} weight="bold" />
              {saving ? "正在保存" : "保存这一页"}
            </button>
          </footer>
        </form>
      </section>
    </div>
  );
}
