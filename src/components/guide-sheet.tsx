import { useDialogFocus } from "./use-dialog-focus";
import { CheckCircle, DownloadSimple, FolderOpen, MapPin, PencilSimpleLine, ShieldCheck, UploadSimple, X } from "@phosphor-icons/react";
import type { VisualSkin } from "./visual-skin";
import type { ArchiveStatus } from "@/data/memory-repository";

export function GuideSheet({
  visualSkin,
  archive,
  onClose,
  onReplayOnboarding,
  onSelectSkin,
  onExport,
  onImport,
  onBindFolder,
  onOpenStorage,
  samplesVisible,
  onToggleSamples,
}: {
  visualSkin: VisualSkin;
  archive: ArchiveStatus;
  onClose: () => void;
  onReplayOnboarding: () => void;
  onSelectSkin: (skin: VisualSkin) => void;
  onExport: () => void;
  onImport: () => void;
  onBindFolder: () => void;
  onOpenStorage?: () => void;
  samplesVisible?: boolean;
  onToggleSamples?: () => void;
}) {
  const dialogRef = useDialogFocus(onClose);
  const storageLabel = archive.folderBound
    ? archive.mode === "native"
      ? `${archive.ownerName || "你"}的本地档案已校验${archive.folderName ? ` · ${archive.folderName}` : ""}`
      : `已写入本地文件夹${archive.folderName ? ` · ${archive.folderName}` : ""}`
    : archive.mode === "memory"
      ? "这次打开还保不住，请先导出一份"
      : "已写进这台设备的本地档案";

  return (
    <div className="guide-sheet-backdrop" role="presentation" onMouseDown={onClose}>
      <aside
        ref={dialogRef}
        className="guide-sheet"
        role="dialog"
        aria-modal="true"
        aria-labelledby="guide-sheet-title"
        onMouseDown={(event) => event.stopPropagation()}
      >
        <header>
          <div>
            <p className="eyebrow">使用指南</p>
            <h2 id="guide-sheet-title">怎样开始</h2>
          </div>
          <button type="button" onClick={onClose} aria-label="关闭使用指南">
            <X size={20} weight="light" />
          </button>
        </header>
        <ol className="guide-sheet__steps">
          <li>
            <MapPin size={21} weight="light" />
            <div>
              <strong>点亮足迹</strong>
              <span>先标记去过的地方，也可以稍后再改。</span>
            </div>
          </li>
          <li>
            <CheckCircle size={21} weight="light" />
            <div>
              <strong>打开一省</strong>
              <span>点地图上的省，查看这一省的故事。</span>
            </div>
          </li>
          <li>
            <PencilSimpleLine size={21} weight="light" />
            <div>
              <strong>写下一页</strong>
              <span>一句话即可保存。对应地点会正式亮起。</span>
            </div>
          </li>
        </ol>
        <section className="guide-sheet__vault" aria-label="本地档案">
          <p>本地档案</p>
          <strong>{storageLabel}</strong>
          <span>
            {archive.personalCount > 0
              ? `已留下 ${archive.personalCount} 个自己写下的瞬间`
              : "还没有自己写下的瞬间"}
          </span>
          <div className="guide-sheet__vault-actions">
            <button type="button" onClick={onExport}>
              <DownloadSimple size={16} weight="light" />
              导出备份
            </button>
            <button type="button" onClick={onImport}>
              <UploadSimple size={16} weight="light" />
              导入恢复
            </button>
            {archive.folderSupported && archive.mode !== "native" ? (
              <button type="button" onClick={onBindFolder}>
                <FolderOpen size={16} weight="light" />
                {archive.folderBound ? "更新本地文件夹" : "保存到本地文件夹"}
              </button>
            ) : null}
            {onOpenStorage ? (
              <button type="button" onClick={onOpenStorage}>
                保存记录
              </button>
            ) : null}
          </div>
          <small>
            {archive.mode === "native"
              ? "每次保存都会生成可核对的时间回执；记忆正文、图片与恢复点只写在你选择的本地硬盘目录。"
              : "封装到自己的电脑或手机后，记忆只写在这台设备里。换浏览器、清缓存或重装前，先导出一份。"}
          </small>
        </section>
        <p className="guide-sheet__privacy">
          <ShieldCheck size={18} weight="light" />
          {archive.mode === "native"
            ? "内容不会上传。关闭应用后再打开，仍会连接同一份本地档案。"
            : "内容不会上传。下次打开同一浏览器，档案还在。"}
        </p>
        <button className="guide-sheet__replay" type="button" onClick={onReplayOnboarding}>
          重新选择足迹
          <small>保留现有记录，不会清空数据</small>
        </button>
        {onToggleSamples ? (
          <button className="guide-sheet__replay" type="button" onClick={onToggleSamples}>
            {samplesVisible ? "收起样片" : "对照样片"}
            <small>样片不是你的记忆，只用来看一页档案长什么样</small>
          </button>
        ) : null}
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
