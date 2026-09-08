import { useDialogFocus } from "./use-dialog-focus";
import { CheckCircle, ClockCounterClockwise, FolderOpen, PencilSimple, X } from "@phosphor-icons/react";
import { useMemo, useState } from "react";
import type { ArchiveStatus } from "@/data/memory-repository";
import type { NativeCommitReceipt } from "@/data/native-archive";

function receiptSentence(receipt: NativeCommitReceipt) {
  const place = receipt.province?.displayName || "未注明省份";
  if (receipt.action === "memory.deleted") return `移入恢复区：一条关于${place}的记录`;
  if (receipt.action === "memory.updated") return `更新了一条关于${place}的记录`;
  if (receipt.action === "memory.imported") return `从旧版导入了一条关于${place}的记录`;
  return `保存了一条关于${place}的记录`;
}

function commitTime(value: string) {
  const date = new Date(value);
  if (Number.isNaN(date.valueOf())) return value;
  return date.toLocaleString("zh-CN", {
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  });
}

export function StorageDirectorySheet({
  archive,
  receipts,
  onClose,
  onRename,
  onRestore,
  onExport,
  onImport,
}: {
  archive: ArchiveStatus;
  receipts: NativeCommitReceipt[];
  onClose: () => void;
  onRename: (name: string) => Promise<void>;
  onRestore: () => Promise<void>;
  onExport: () => void;
  onImport: () => void;
}) {
  const dialogRef = useDialogFocus(onClose);
  const [editing, setEditing] = useState(false);
  const [name, setName] = useState(archive.ownerName || "");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const memoryReceipts = useMemo(
    () => receipts.filter((receipt) => receipt.memoryId && receipt.status === "verified"),
    [receipts],
  );

  const saveName = async () => {
    setBusy(true);
    setMessage("");
    try {
      await onRename(name);
      setEditing(false);
      setMessage("名字已经写回本地档案");
    } catch (error) {
      setMessage(error instanceof Error ? error.message : String(error));
    } finally {
      setBusy(false);
    }
  };

  const restore = async () => {
    setBusy(true);
    setMessage("");
    try {
      await onRestore();
      setMessage("已从最近的本地恢复点重新校验");
    } catch (error) {
      setMessage(error instanceof Error ? error.message : String(error));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="storage-directory-backdrop" role="presentation" onMouseDown={onClose}>
      <section
        ref={dialogRef}
        className="storage-directory-sheet"
        role="dialog"
        aria-modal="true"
        aria-labelledby="storage-directory-title"
        onMouseDown={(event) => event.stopPropagation()}
      >
        <header>
          <div>
            <p className="eyebrow">{archive.ownerName ? `${archive.ownerName}的人生地图` : "我的人生地图"}</p>
            <h2 id="storage-directory-title">存储目录</h2>
          </div>
          <button className="icon-button" type="button" onClick={onClose} aria-label="关闭存储目录">
            <X size={22} weight="light" />
          </button>
        </header>

        <section className="storage-directory-owner" aria-label="档案主人">
          <div>
            <span>档案主人</span>
            {editing ? (
              <input value={name} maxLength={24} autoFocus onChange={(event) => setName(event.target.value)} />
            ) : (
              <strong>{archive.ownerName}</strong>
            )}
          </div>
          {editing ? (
            <button type="button" disabled={busy || !name.trim()} onClick={() => void saveName()}>保存名字</button>
          ) : (
            <button type="button" onClick={() => setEditing(true)}>
              <PencilSimple size={15} weight="light" /> 修改
            </button>
          )}
        </section>

        <section className="storage-directory-location" aria-label="本地档案位置">
          <FolderOpen size={19} weight="light" />
          <div>
            <span>本地硬盘档案</span>
            <strong title={archive.archivePath}>{archive.archivePath}</strong>
          </div>
          <p><CheckCircle size={15} weight="fill" /> 已保存到本机 · 校验完整</p>
        </section>

        <div className="storage-backup-actions">
          <button type="button" className="secondary-button" onClick={onExport}>导出备份</button>
          <button type="button" className="secondary-button" onClick={onImport}>导入恢复</button>
        </div>
        <section className="storage-directory-ledger" aria-label="保存时间目录">
          <header>
            <div>
              <span>保存时间目录</span>
              <strong>{memoryReceipts.length} 次已校验记录</strong>
            </div>
            <button type="button" disabled={busy} onClick={() => void restore()}>
              <ClockCounterClockwise size={15} weight="light" /> 校验最近恢复点
            </button>
          </header>
          <div className="storage-directory-ledger__list">
            {memoryReceipts.length ? (
              memoryReceipts.map((receipt) => (
                <article key={receipt.commitId}>
                  <time dateTime={receipt.occurredAt}>{commitTime(receipt.occurredAt)}</time>
                  <p>{receiptSentence(receipt)}</p>
                  <span><CheckCircle size={13} weight="fill" /> 已完整写入</span>
                </article>
              ))
            ) : (
              <p className="storage-directory-empty">第一条记忆保存后，会在这里留下时间与省份回执。</p>
            )}
          </div>
        </section>
        {message ? <p className="storage-directory-message" role="status">{message}</p> : null}
        <footer>只显示保存时间与省份，不展示记忆正文。</footer>
      </section>
    </div>
  );
}
