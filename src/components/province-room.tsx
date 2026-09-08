import { ArrowLeft, ArrowRight, Plus } from "@phosphor-icons/react";
import type { CSSProperties } from "react";
import type { Memory } from "@/data/types";
import { provinceRoom } from "@/data/province-rooms";
import type { ProvincePlace } from "@/data/place";

type ProvinceRoomProps = {
  place: ProvincePlace;
  memories: Memory[];
  archiveMemory: Memory | null;
  onBackToMap: () => void;
  onOpenMemory: (id: string) => void;
  onCloseArchive: () => void;
  onWrite: () => void;
  onEdit: () => void;
  onRetrospect: () => void;
  onDelete?: () => void;
  onMarkVisited: () => void;
};

export function ProvinceRoom({
  place,
  memories,
  archiveMemory,
  onBackToMap,
  onOpenMemory,
  onCloseArchive,
  onWrite,
  onEdit,
  onRetrospect,
  onDelete,
  onMarkVisited,
}: ProvinceRoomProps) {
  const room = provinceRoom({ shortName: place.shortName, province: place.province });
  const style = {
    "--room-wash": room.wash,
    "--room-ink": room.ink,
    "--room-muted": room.muted,
    "--room-accent": room.accent,
    "--room-paper": room.paper,
  } as CSSProperties;

  return (
    <section
      className={`province-room province-room--${room.school} province-room--${room.tone}${archiveMemory ? " province-room--archive" : ""}`}
      style={style}
      aria-label={`${place.shortName}的一页`}
    >
      <div className="province-room__world" aria-hidden="true">
        <div className="province-room__field">
          <img src={room.src} alt="" />
        </div>
        <div className="province-room__emblem">
          <img src={room.src} alt="" />
        </div>
        <div className="province-room__veil" />
        <div className="province-room__grain" />
      </div>

      <header className="province-room__nav">
        <button
          className="room-back"
          type="button"
          onClick={archiveMemory ? onCloseArchive : onBackToMap}
        >
          <ArrowLeft size={18} weight="light" />
          {archiveMemory ? `回到${place.shortName}` : "回到中国地图"}
        </button>
        <p className="room-school">{room.school === "leiter" ? "透过玻璃看" : "淡的白昼"}</p>
      </header>

      {archiveMemory ? (
        <article className="room-archive room-archive--magazine">
          <header className="magazine-folio">
            <p>
              {archiveMemory.city} · {archiveMemory.dateLabel}
            </p>
            <p>{archiveMemory.province}</p>
          </header>
          <div className={`magazine-spread${archiveMemory.coverOriginal || archiveMemory.cover ? "" : " magazine-spread--text"}`}>
            {archiveMemory.coverOriginal || archiveMemory.cover ? (
              <figure className="magazine-plate">
                <img src={archiveMemory.coverOriginal || archiveMemory.cover} alt={archiveMemory.chapter || `${archiveMemory.city}的个人照片`} />
                <figcaption>{archiveMemory.chapter || archiveMemory.title}</figcaption>
              </figure>
            ) : null}
            <div className="magazine-well">
              {archiveMemory.oneLine || archiveMemory.title ? (
                <p className="magazine-dek">{archiveMemory.oneLine || archiveMemory.title}</p>
              ) : null}
              <section className="room-prose room-prose--near">
                <p className="room-prose__mark">瞬 · 当时的记录</p>
                <p>{archiveMemory.story || "还没有留下温度。也可以先空着。"}</p>
              </section>
              <section className="room-prose room-prose--far">
                <p className="room-prose__mark">溯 · 后来的回望</p>
                {archiveMemory.retrospections.length > 0 ? (
                  <ol className="retrospection-list">
                    {archiveMemory.retrospections.map((entry) => (
                      <li key={entry.id}>
                        <time dateTime={entry.writtenAt}>
                          {new Date(entry.writtenAt).toLocaleDateString("zh-CN")}
                        </time>
                        <p>{entry.text}</p>
                      </li>
                    ))}
                  </ol>
                ) : (
                  <p>{archiveMemory.reflection || "现在的你，还没有回来找过这一刻。"}</p>
                )}
              </section>
              {(archiveMemory.selfState ||
                archiveMemory.subjectiveEvaluation ||
                archiveMemory.emotion.length > 0) && (
                <dl className="moment-imprint">
                  {archiveMemory.selfState ? (
                    <div>
                      <dt>当时的自己</dt>
                      <dd>{archiveMemory.selfState}</dd>
                    </div>
                  ) : null}
                  {archiveMemory.subjectiveEvaluation ? (
                    <div>
                      <dt>我的评价</dt>
                      <dd>
                        {archiveMemory.subjectiveEvaluation}
                        {archiveMemory.evaluationReason
                          ? ` · ${archiveMemory.evaluationReason}`
                          : ""}
                      </dd>
                    </div>
                  ) : null}
                  {archiveMemory.emotion.length > 0 ? (
                    <div>
                      <dt>情绪</dt>
                      <dd>{archiveMemory.emotion.join("、")}</dd>
                    </div>
                  ) : null}
                </dl>
              )}
              <footer className="room-archive__actions">
                <button className="room-primary" type="button" onClick={onRetrospect}>
                  从今天回望
                </button>
                <button className="room-primary" type="button" onClick={onEdit}>
                  整理这一瞬
                </button>
                {onDelete ? (
                  <details className="memory-more">
                    <summary>更多操作</summary>
                    <button className="room-drop" type="button" onClick={onDelete}>拿掉这一页</button>
                  </details>
                ) : null}
              </footer>
            </div>
          </div>
        </article>
      ) : (
        <div className="room-index">
          <div className="room-index__hero">
            <p className="eyebrow">{place.province}</p>
            <h2>{place.shortName}</h2>
            <p className="room-whisper">{room.whisper}</p>
            {memories.length > 0 ? (
              <p className="room-count">{`${memories.length} 页已写下`}</p>
            ) : null}
          </div>
          {memories.length > 0 ? (
            <ul className="room-pages">
              {memories.map((memory) => (
                <li key={memory.id}>
                  <button
                    type="button"
                    className={`room-page${memory.cover ? "" : " room-page--text"}`}
                    onClick={() => onOpenMemory(memory.id)}
                  >
                    {memory.cover ? (
                      <img src={memory.cover} alt="" className="room-page__print" />
                    ) : null}
                    <span className="room-page__copy">
                      <strong>{memory.city}</strong>
                      <em>{memory.dateLabel}</em>
                      <span>{memory.story || memory.oneLine || memory.title}</span>
                    </span>
                    <ArrowRight size={18} weight="light" />
                  </button>
                </li>
              ))}
            </ul>
          ) : (
            <div className="room-empty">
              <p className="room-empty__mark">故事可以慢慢写。</p>
              <p>记得去过这里，就先留下足迹。</p>
              <p>照片和故事，等想起来时再补。</p>
              <button className="room-secondary" type="button" onClick={onMarkVisited}>选择我去过的地方</button>
            </div>
          )}
          <button className="room-primary" type="button" onClick={onWrite}>
            <Plus size={18} weight="light" />
            {memories.length > 0 ? "再写一页" : "写下第一页"}
          </button>
        </div>
      )}
    </section>
  );
}
