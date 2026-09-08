import { useDialogFocus } from "./use-dialog-focus";
import { useState } from "react";
import { ArrowCounterClockwise, X } from "@phosphor-icons/react";
import type { Memory } from "@/data/types";

type RetrospectionEditorProps = {
  memory: Memory;
  onClose: () => void;
  onSave: (text: string) => Promise<void>;
};

export function RetrospectionEditor({ memory, onClose, onSave }: RetrospectionEditorProps) {
  const [text, setText] = useState("");
  const [discarding, setDiscarding] = useState(false);
  const [saving, setSaving] = useState(false);

  const requestClose = () => {
    if (saving) return;
    if (text.trim()) setDiscarding(true);
    else onClose();
  };
  const dialogRef = useDialogFocus(requestClose);

  const submit = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!text.trim()) return;
    setSaving(true);
    await onSave(text.trim());
    setSaving(false);
  };

  return (
    <div className="dialog-backdrop" role="presentation" onMouseDown={requestClose}>
      <section
        ref={dialogRef}
        className="retrospection-dialog"
        role="dialog"
        aria-modal="true"
        aria-labelledby="retrospection-title"
        onMouseDown={(event) => event.stopPropagation()}
      >
        <header className="dialog-header">
          <div>
            <p className="eyebrow">溯 · 后来的回望</p>
            <h2 id="retrospection-title">再遇见那时的自己</h2>
          </div>
          <button className="icon-button" type="button" onClick={requestClose} aria-label="关闭回望">
            <X size={22} weight="light" />
          </button>
        </header>
        <form className="retrospection-form" onSubmit={submit}>
          <blockquote>{memory.oneLine || memory.title}</blockquote>
          <label>
            <span>今天的你，想对那时说什么？</span>
            <textarea
              value={text}
              onChange={(event) => setText(event.target.value)}
              placeholder="不用总结人生。只写今天真实出现的话。"
              rows={6}
              autoFocus
            />
          </label>
          <footer className="dialog-actions">
            {discarding ? <div className="discard-notice" role="alert"><span>这段回望还没有保存。</span><button type="button" onClick={() => setDiscarding(false)}>继续写</button><button type="button" onClick={onClose}>放弃修改</button></div> : null}
            <span className="dialog-actions__spacer" />
            <button className="secondary-button" type="button" onClick={requestClose}>
              先不说
            </button>
            <button className="save-button" type="submit" disabled={saving || !text.trim()}>
              <ArrowCounterClockwise size={17} weight="light" />
              {saving ? "正在写回去" : "留给过去的我"}
            </button>
          </footer>
        </form>
      </section>
    </div>
  );
}
