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
  const [saving, setSaving] = useState(false);

  const submit = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!text.trim()) return;
    setSaving(true);
    await onSave(text.trim());
    setSaving(false);
  };

  return (
    <div className="dialog-backdrop" role="presentation" onMouseDown={onClose}>
      <section
        className="retrospection-dialog"
        role="dialog"
        aria-modal="true"
        aria-labelledby="retrospection-title"
        onMouseDown={(event) => event.stopPropagation()}
      >
        <header className="dialog-header">
          <div>
            <p className="eyebrow">溯 · 回到{memory.dateLabel}</p>
            <h2 id="retrospection-title">再遇见那时的自己</h2>
          </div>
          <button className="icon-button" type="button" onClick={onClose} aria-label="关闭回望">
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
            <span className="dialog-actions__spacer" />
            <button className="secondary-button" type="button" onClick={onClose}>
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
