import { ArrowRight, CaretRight, Plus } from "@phosphor-icons/react";
import type { Memory } from "@/data/types";
import { placeAtmosphere } from "@/data/place-atmosphere";

type MemorySheetProps = {
  memory: Memory | null;
  onOpenArchive: () => void;
  onCreate: () => void;
  onClose: () => void;
};

export function MemorySheet({ memory, onOpenArchive, onCreate, onClose }: MemorySheetProps) {
  if (!memory) return null;
  const atmosphere = placeAtmosphere(memory);
  return (
    <article
      className={atmosphere.src ? "memory-sheet memory-sheet--atmosphere" : "memory-sheet"}
      aria-live="polite"
    >
      {atmosphere.src ? (
        <div className={`place-atmosphere place-atmosphere--${atmosphere.school}`} aria-hidden="true">
          <img src={atmosphere.src} alt="" />
        </div>
      ) : (
        <img src="/assets/botanical-corner.png" alt="" aria-hidden="true" className="botanical-corner" />
      )}
      <button className="memory-sheet__collapse" type="button" onClick={onClose} aria-label="收起旅行档案">
        <span>收起档案</span>
        <CaretRight size={16} weight="light" aria-hidden="true" />
      </button>
      <header className="memory-sheet__header">
        <p className="eyebrow">{memory.isExample ? "示例档案 · 可自由体验" : "我的旅行档案"}</p>
        <h1>
          {memory.city}，{memory.dateLabel}
        </h1>
        <p className="memory-title">{memory.title}</p>
      </header>
      {memory.cover && (
        <figure className="rinko-print">
          <img src={memory.cover} alt={`${memory.city}的一张贴图`} />
        </figure>
      )}
      <section className="story-section">
        <h2>未冷</h2>
        <p>{memory.story || "还没有留下温度。也可以先空着。"}</p>
      </section>
      <section className="reflection-grid">
        <div>
          <h2>已远</h2>
          <p>{memory.reflection || "也可以先不说。"}</p>
        </div>
        <div>
          <h2>留给未来</h2>
          <p>继续保持好奇，慢慢走，你会遇见更多的自己。</p>
        </div>
      </section>
      <footer className="memory-actions">
        <button className="primary-action" type="button" onClick={onOpenArchive}>
          <span>进入完整档案</span>
          <ArrowRight size={20} weight="light" aria-hidden="true" />
        </button>
        <button className="text-action" type="button" onClick={onCreate}>
          <Plus size={17} weight="light" aria-hidden="true" />
          保存新的记忆
        </button>
      </footer>
    </article>
  );
}
