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
  onDelete?: () => void;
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
  onDelete,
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
        <button className="room-back" type="button" onClick={archiveMemory ? onCloseArchive : onBackToMap}>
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
          <div className="magazine-spread">
            <figure className="magazine-plate">
              <img
                src={archiveMemory.cover || room.src}
                alt={archiveMemory.chapter || `${archiveMemory.city}的一张`}
              />
              <figcaption>{archiveMemory.chapter || archiveMemory.title}</figcaption>
            </figure>
            <div className="magazine-well">
              {archiveMemory.title ? <p className="magazine-dek">{archiveMemory.title}</p> : null}
              <section className="room-prose room-prose--near">
                <p className="room-prose__mark">未冷</p>
                <p>{archiveMemory.story || "还没有留下温度。也可以先空着。"}</p>
              </section>
              <section className="room-prose room-prose--far">
                <p className="room-prose__mark">已远</p>
                <p>{archiveMemory.reflection || "也可以先不说。"}</p>
              </section>
              <footer className="room-archive__actions">
                <button className="room-primary" type="button" onClick={onEdit}>
                  整理这段档案
                </button>
                {onDelete ? (
                  <button className="room-drop" type="button" onClick={onDelete}>
                    拿掉这一页
                  </button>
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
                  <button type="button" className="room-page" onClick={() => onOpenMemory(memory.id)}>
                    {memory.cover ? (
                      <img src={memory.cover} alt="" className="room-page__print" />
                    ) : (
                      <span className="room-page__blank" />
                    )}
                    <span className="room-page__copy">
                      <strong>{memory.city}</strong>
                      <em>{memory.dateLabel}</em>
                      <span>{memory.title}</span>
                    </span>
                    <ArrowRight size={18} weight="light" />
                  </button>
                </li>
              ))}
            </ul>
          ) : (
            <div className="room-empty">
              <p className="room-empty__mark">这一页还白着。</p>
              <p>空白，也是一种去过。</p>
              <p>地图只把你带到门口。写不写，是后来的事。</p>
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
