import { useEffect, useState } from "react";
import { Check, Image as ImageIcon, Trash, X } from "@phosphor-icons/react";
import type { Memory, MemoryDraft } from "@/data/types";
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
  chapter: "",
  story: "",
  reflection: "",
  tags: [],
  people: [],
  emotion: [],
  cover: "",
};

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
  onDelete: (id: string) => Promise<void>;
};

export function MemoryEditor({ initialMemory, onClose, onSave, onDelete }: MemoryEditorProps) {
  const [form, setForm] = useState<MemoryDraft>(EMPTY_MEMORY);
  const [saving, setSaving] = useState(false);
  const [reshooting, setReshooting] = useState(false);
  const [reshot, setReshot] = useState(false);
  const isEditing = Boolean(initialMemory?.id);

  useEffect(() => {
    setForm(initialMemory ? { ...EMPTY_MEMORY, ...initialMemory } : EMPTY_MEMORY);
    setReshot(false);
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
    const title = form.title.trim() || `${city}的记忆`;
    if (!province || !city) return;
    setSaving(true);
    await onSave({ ...form, province, city, title });
    setSaving(false);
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
            <p className="eyebrow">{isEditing ? "继续整理" : "保存新的记忆"}</p>
            <h2 id="editor-title">{form.province ? `从${shortProvinceName(form.province)}开始` : "从一个地方开始"}</h2>
          </div>
          <button className="icon-button" type="button" onClick={onClose} aria-label="关闭编辑器">
            <X size={22} weight="light" />
          </button>
        </header>
        <form className="memory-form" onSubmit={handleSubmit}>
          <div className="form-row form-row--two">
            <label>
              <span>城市</span>
              <input
                list="city-presets"
                value={form.city}
                onChange={(event) => handleCityChange(event.target.value)}
                placeholder="可以只写这个省，城市以后再补"
                required={false}
              />
              <datalist id="city-presets">
                {Object.keys(CITY_PRESETS).map((city) => (
                  <option value={city} key={city} />
                ))}
              </datalist>
            </label>
            <label>
              <span>省份</span>
              <input
                value={form.province}
                onChange={(event) => update("province", event.target.value)}
                placeholder="例如：广东省"
                required
              />
            </label>
          </div>
          <div className="form-row form-row--two">
            <label>
              <span>日期</span>
              <input type="month" value={form.date} onChange={(event) => update("date", event.target.value)} />
            </label>
            <label>
              <span>记忆中的时间</span>
              <input
                value={form.dateLabel}
                onChange={(event) => update("dateLabel", event.target.value)}
                placeholder="例如：2025年春"
              />
            </label>
          </div>
          <label>
            <span>这段旅行叫什么？</span>
            <input
              value={form.title}
              onChange={(event) => update("title", event.target.value)}
              placeholder="给它一个只有你知道的名字，也可以先空着"
            />
          </label>
          <label>
            <span>还在身上的</span>
            <textarea
              value={form.story}
              onChange={(event) => update("story", event.target.value)}
              placeholder="气味、脚步、那一阵冷或热。不用写完整。"
              rows={5}
            />
          </label>
          <label>
            <span>现在才说的</span>
            <textarea
              value={form.reflection}
              onChange={(event) => update("reflection", event.target.value)}
              placeholder="也可以空着。有的事，先合上。"
              rows={3}
            />
          </label>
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
                placeholder="期待、自由"
              />
            </label>
          </div>
          <label>
            <span>标签</span>
            <input
              value={listToText(form.tags)}
              onChange={(event) => update("tags", textToList(event.target.value))}
              placeholder="春天、独自旅行"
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
                {form.cover ? "换一张，重新拍" : "放一张原图进来"}
                <input type="file" accept="image/*" onChange={handleImage} disabled={reshooting} />
              </label>
              <p>
                {reshooting
                  ? "正在按川内的方式从原图里重拍一张…"
                  : reshot
                    ? "已重拍成贴图。原图只当作底片，完整的重拍程序以后再单独做。"
                    : "你给的是全景，这里先做成一张川内式贴图。"}
              </p>
            </div>
          </div>
          <details className="advanced-fields">
            <summary>位置坐标</summary>
            <div className="form-row form-row--two">
              <label>
                <span>纬度</span>
                <input
                  type="number"
                  step="any"
                  value={form.lat}
                  onChange={(event) => update("lat", Number(event.target.value))}
                />
              </label>
              <label>
                <span>经度</span>
                <input
                  type="number"
                  step="any"
                  value={form.lng}
                  onChange={(event) => update("lng", Number(event.target.value))}
                />
              </label>
            </div>
          </details>
          <footer className="dialog-actions">
            {isEditing && initialMemory?.id && (
              <button className="danger-button" type="button" onClick={() => onDelete(initialMemory.id!)}>
                <Trash size={17} weight="light" />
                删除
              </button>
            )}
            <span className="dialog-actions__spacer" />
            <button className="secondary-button" type="button" onClick={onClose}>
              稍后再写
            </button>
            <button className="save-button" type="submit" disabled={saving || reshooting}>
              <Check size={18} weight="bold" />
              {saving ? "正在保存" : "保存到我的档案"}
            </button>
          </footer>
        </form>
      </section>
    </div>
  );
}
