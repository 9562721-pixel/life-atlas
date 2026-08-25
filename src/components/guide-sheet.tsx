import { CheckCircle, MapPin, PencilSimpleLine, ShieldCheck, X } from "@phosphor-icons/react";
import type { VisualSkin } from "./visual-skin";

export function GuideSheet({
  visualSkin,
  onClose,
  onReplayOnboarding,
  onSelectSkin,
}: {
  visualSkin: VisualSkin;
  onClose: () => void;
  onReplayOnboarding: () => void;
  onSelectSkin: (skin: VisualSkin) => void;
}) {
  return (
    <div className="guide-sheet-backdrop" role="presentation" onMouseDown={onClose}>
      <aside
        className="guide-sheet"
        role="dialog"
        aria-modal="true"
        aria-labelledby="guide-sheet-title"
        onMouseDown={(event) => event.stopPropagation()}
      >
        <header>
          <div>
            <p className="eyebrow">使用指南</p>
            <h2 id="guide-sheet-title">三步点亮人生地图</h2>
          </div>
          <button type="button" onClick={onClose} aria-label="关闭使用指南">
            <X size={20} weight="light" />
          </button>
        </header>
        <ol className="guide-sheet__steps">
          <li>
            <MapPin size={21} weight="light" />
            <div>
              <strong>选择省份</strong>
              <span>先标记去过的地方，也可以稍后再改。</span>
            </div>
          </li>
          <li>
            <CheckCircle size={21} weight="light" />
            <div>
              <strong>进入城市</strong>
              <span>点地图或省份目录，查看和整理当地档案。</span>
            </div>
          </li>
          <li>
            <PencilSimpleLine size={21} weight="light" />
            <div>
              <strong>捕捉瞬间</strong>
              <span>写下一页并保存，对应地点就会正式点亮。</span>
            </div>
          </li>
        </ol>
        <p className="guide-sheet__privacy">
          <ShieldCheck size={18} weight="light" />
          当前内容只保存在这台设备的本地档案中。
        </p>
        <button className="guide-sheet__replay" type="button" onClick={onReplayOnboarding}>
          重新选择我去过的地方
          <small>保留现有档案，不会清空数据</small>
        </button>
        <section className="guide-sheet__edition" aria-label="装帧选择">
          <p>装帧</p>
          <div>
            <button
              type="button"
              aria-pressed={visualSkin === "realist"}
              onClick={() => onSelectSkin("realist")}
            >
              02 · 影像地图
            </button>
            <button
              type="button"
              aria-pressed={visualSkin === "archive"}
              onClick={() => onSelectSkin("archive")}
            >
              01 · 纸本叙事
            </button>
          </div>
        </section>
      </aside>
    </div>
  );
}
