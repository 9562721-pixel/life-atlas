import { useCallback, useEffect, useMemo, useRef, useState, lazy, Suspense } from "react";
import {
  Archive,
  MapTrifold,
  Plus,
  X,
} from "@phosphor-icons/react";
import { MemoryEditor } from "./memory-editor";
import { ProvinceRoom } from "./province-room";
import { memoryRepository, SEED_MEMORIES } from "@/data/memory-repository";
import type { Memory, MemoryDraft } from "@/data/types";
import { shortProvinceName, provincePlace, type ProvincePlace } from "@/data/place";
import { allProvinceRooms } from "@/data/province-rooms";

const ClientLifeMap = lazy(() =>
  import("./client-life-map").then((module) => ({ default: module.ClientLifeMap })),
);

function placeFromMemory(memory: Memory): ProvincePlace {
  return {
    province: memory.province,
    shortName: shortProvinceName(memory.province),
    lat: memory.lat,
    lng: memory.lng,
  };
}

function ArchiveIndex({
  memories,
  onClose,
  onSelect,
}: {
  memories: Memory[];
  onClose: () => void;
  onSelect: (id: string) => void;
}) {
  return (
    <div className="dialog-backdrop" role="presentation" onMouseDown={onClose}>
      <section
        className="index-dialog"
        role="dialog"
        aria-modal="true"
        onMouseDown={(event) => event.stopPropagation()}
      >
        <header className="dialog-header">
          <div>
            <p className="eyebrow">我的档案目录</p>
            <h2>走过的地方</h2>
          </div>
          <button className="icon-button" type="button" onClick={onClose} aria-label="关闭档案目录">
            <X size={22} weight="light" />
          </button>
        </header>
        <div className="archive-index-list">
          {[...memories].reverse().map((memory) => (
            <button key={memory.id} type="button" onClick={() => onSelect(memory.id)}>
              <span className="archive-index-date">{memory.dateLabel}</span>
              <strong>{memory.city}</strong>
              <span>{memory.title}</span>
            </button>
          ))}
        </div>
      </section>
    </div>
  );
}

function CoverGate({
  fading,
  onEnter,
  rootRef,
}: {
  fading: boolean;
  onEnter: () => void;
  rootRef: { current: HTMLDivElement | null };
}) {
  return (
    <div ref={rootRef} className={fading ? "cover-gate is-leaving" : "cover-gate"}>
      <div
        className="cover-gate__hit"
        role="button"
        tabIndex={0}
        onPointerDown={onEnter}
        onClick={onEnter}
        onKeyDown={(event) => {
          if (event.key === "Enter" || event.key === " ") {
            event.preventDefault();
            onEnter();
          }
        }}
      >
        <p className="cover-gate__logo">人生地图</p>
        <div className="cover-gate__epigraph">
          <p>纸还合着。</p>
          <p>你要自己掀开。</p>
        </div>
        <span className="cover-gate__enter">进入</span>
      </div>
    </div>
  );
}

export function TravelArchiveApp() {
  const [memories, setMemories] = useState<Memory[]>(SEED_MEMORIES);
  const [selectedId, setSelectedId] = useState<string | null>(SEED_MEMORIES[SEED_MEMORIES.length - 1]?.id ?? null);
  const [loading, setLoading] = useState(false);
  const [editorMemory, setEditorMemory] = useState<Memory | MemoryDraft | undefined>(undefined);
  const [editorOpen, setEditorOpen] = useState(false);
  const [indexOpen, setIndexOpen] = useState(false);
  const [gate, setGate] = useState<"cover" | "open">("cover");
  const [coverFading, setCoverFading] = useState(false);
  const enteringRef = useRef(false);
  const coverRef = useRef<HTMLDivElement | null>(null);
  const [examplesHidden, setExamplesHidden] = useState(false);
  const [toast, setToast] = useState("");
  const [whisperOpen, setWhisperOpen] = useState(true);
  const [openProvince, setOpenProvince] = useState<ProvincePlace | null>(null);
  const [archiveOpen, setArchiveOpen] = useState(false);
  const [leaving, setLeaving] = useState(false);
  const [slide, setSlide] = useState(0);
  const [mapOpen, setMapOpen] = useState(false);
  const [mapEntering, setMapEntering] = useState(false);

  const hasPersonalMemories = memories.some((memory) => !memory.isExample);
  const hasExampleMemories = memories.some((memory) => memory.isExample);
  const visibleMemories = useMemo(() => {
    if (examplesHidden && hasPersonalMemories) {
      return memories.filter((memory) => !memory.isExample);
    }
    return memories;
  }, [examplesHidden, hasPersonalMemories, memories]);

  const rooms = useMemo(() => allProvinceRooms(), []);
  const writtenNames = useMemo(
    () => new Set(visibleMemories.map((memory) => shortProvinceName(memory.province))),
    [visibleMemories],
  );
  const deck = useMemo(() => {
    const list = [...rooms];
    for (const room of rooms) {
      if (writtenNames.has(room.shortName)) list.push(room);
    }
    return list;
  }, [rooms, writtenNames]);
  const currentRoom = deck[slide % deck.length] || rooms[0];
  const [pane, setPane] = useState({ a: currentRoom, b: currentRoom, show: "a" as "a" | "b" });
  const currentMemory = useMemo(() => {
    const inRoom = visibleMemories.filter(
      (memory) => shortProvinceName(memory.province) === currentRoom.shortName,
    );
    if (!inRoom.length) return null;
    return inRoom.reduce((latest, item) =>
      (item.date || item.updatedAt) > (latest.date || latest.updatedAt) ? item : latest,
    );
  }, [visibleMemories, currentRoom]);
  const selectedMemory = useMemo(
    () =>
      visibleMemories.find((memory) => memory.id === selectedId) ||
      visibleMemories[visibleMemories.length - 1] ||
      null,
    [visibleMemories, selectedId],
  );
  const provinceMemories = useMemo(() => {
    if (!openProvince) return [];
    return visibleMemories.filter(
      (memory) => shortProvinceName(memory.province) === openProvince.shortName,
    );
  }, [openProvince, visibleMemories]);
  const archiveMemory = archiveOpen
    ? provinceMemories.find((memory) => memory.id === selectedId) || provinceMemories[provinceMemories.length - 1] || null
    : null;

  const refreshMemories = async (preferredId?: string) => {
    const next = await memoryRepository.list();
    setMemories(next);
    const personal = next.filter((memory) => !memory.isExample);
    const hideExamples =
      localStorage.getItem("travelarchive.examples.hidden") === "true" && personal.length > 0;
    const visible = hideExamples ? personal : next;
    setSelectedId(preferredId || visible[visible.length - 1]?.id || null);
    setLoading(false);
  };

  useEffect(() => {
    setExamplesHidden(localStorage.getItem("travelarchive.examples.hidden") === "true");
    setWhisperOpen(localStorage.getItem("travelarchive.whisper.dismissed") !== "true");
    void refreshMemories();
  }, []);

  useEffect(() => {
    localStorage.setItem("travelarchive.examples.hidden", String(examplesHidden));
  }, [examplesHidden]);

  useEffect(() => {
    if (!toast) return undefined;
    const timer = window.setTimeout(() => setToast(""), 2600);
    return () => window.clearTimeout(timer);
  }, [toast]);

  useEffect(() => {
    if (gate !== "open" || openProvince || mapOpen) return undefined;
    const timer = window.setTimeout(() => {
      setSlide((index) => index + 1);
    }, 14000);
    return () => window.clearTimeout(timer);
  }, [gate, openProvince, mapOpen, slide]);

  useEffect(() => {
    let cancelled = false;
    const target = currentRoom;
    const image = new Image();
    image.src = target.src;
    const apply = () => {
      if (cancelled) return;
      setPane((prev) => {
        const on = prev.show === "a" ? prev.a : prev.b;
        if (on.shortName === target.shortName && on.src === target.src) return prev;
        if (prev.show === "a") return { ...prev, b: target, show: "b" };
        return { ...prev, a: target, show: "a" };
      });
    };
    image.decode().then(apply).catch(apply);
    return () => {
      cancelled = true;
    };
  }, [currentRoom]);

  const jumpToRoom = (shortName: string) => {
    const index = rooms.findIndex((room) => room.shortName === shortName);
    if (index < 0) return;
    setSlide(index);
  };

  useEffect(() => {
    [1, 2].forEach((offset) => {
      const next = deck[(slide + offset) % deck.length];
      if (!next) return;
      const image = new Image();
      image.src = next.src;
    });
  }, [deck, slide]);

  const enterProvince = (place: ProvincePlace, memoryId?: string, openArchive = false) => {
    setOpenProvince(place);
    if (memoryId) setSelectedId(memoryId);
    setArchiveOpen(openArchive);
    localStorage.setItem("travelarchive.whisper.dismissed", "true");
    setWhisperOpen(false);
    setLeaving(false);
    setMapOpen(false);
  };

  const goToProvince = (place: ProvincePlace, memoryId?: string) => {
    if (openProvince) {
      enterProvince(place, memoryId);
      return;
    }
    if (leaving) return;
    setLeaving(true);
    window.setTimeout(() => enterProvince(place, memoryId), 1100);
  };

  const openMap = () => {
    setMapEntering(true);
    setMapOpen(true);
    window.setTimeout(() => setMapEntering(false), 50);
  };

  const closeMap = () => {
    setMapOpen(false);
  };

  const enterBook = useCallback(() => {
    if (enteringRef.current) return;
    enteringRef.current = true;
    setCoverFading(true);
    window.setTimeout(() => {
      setGate("open");
      setCoverFading(false);
    }, 1800);
  }, []);

  useEffect(() => {
    const go = () => enterBook();
    if (document.documentElement.dataset.entered === "1") go();
    window.addEventListener("life-atlas-enter", go);
    return () => window.removeEventListener("life-atlas-enter", go);
  }, [enterBook]);

  useEffect(() => {
    const node = coverRef.current;
    if (!node || gate !== "cover") return undefined;
    const go = () => enterBook();
    node.addEventListener("pointerdown", go, { capture: true });
    node.addEventListener("click", go, { capture: true });
    return () => {
      node.removeEventListener("pointerdown", go, { capture: true });
      node.removeEventListener("click", go, { capture: true });
    };
  }, [enterBook, gate]);

  const backToMap = () => {
    setOpenProvince(null);
    setArchiveOpen(false);
  };

  const openNewMemory = (seed?: MemoryDraft) => {
    setEditorMemory(seed);
    setEditorOpen(true);
  };
  const openEditMemory = () => {
    setEditorMemory(archiveMemory ?? selectedMemory ?? undefined);
    setEditorOpen(true);
  };
  const writeInProvince = () => {
    if (!openProvince) {
      openNewMemory();
      return;
    }
    openNewMemory({
      city: "",
      province: openProvince.province,
      country: "中国",
      lat: openProvince.lat,
      lng: openProvince.lng,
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
      coverOriginal: "",
    });
  };
  const saveMemory = async (memory: MemoryDraft) => {
    const saved = await memoryRepository.save(memory);
    await refreshMemories(saved.id);
    setEditorOpen(false);
    const next = await memoryRepository.list();
    const justStarted = next.filter((item) => !item.isExample).length === 1 && !memory.id;
    setToast(
      justStarted
        ? "已经写入你的第一段记忆。示例可以随时收起。"
        : "已经保存到你的旅行档案",
    );
    enterProvince(placeFromMemory(saved), saved.id, true);
  };
  const deleteMemory = async (id: string) => {
    if (!window.confirm("确定删除这段记忆吗？删除后无法恢复。")) return;
    await memoryRepository.remove(id);
    await refreshMemories();
    setEditorOpen(false);
    setArchiveOpen(false);
    setToast("这段记忆已删除");
  };
  const openMemoryFromIndex = (id: string) => {
    const memory = visibleMemories.find((item) => item.id === id);
    if (!memory) return;
    enterProvince(placeFromMemory(memory), id, true);
    setIndexOpen(false);
  };

  if (loading) return <main className="loading-screen">正在打开你的旅行档案…</main>;

  const showCover = gate === "cover" || coverFading;
  const showStage = gate === "open" || coverFading;

  return (
    <>
      {showStage && (
    <main className={openProvince ? "app-shell app-shell--province" : "app-shell app-shell--stage"}>
      {openProvince ? (
        <>
          <nav className="side-rail" aria-label="主要导航">
            <div className="wordmark">
              <span>人生地图</span>
              <small>TRAVEL ARCHIVE</small>
            </div>
            <div className="nav-links">
              <button className="nav-link" type="button" onClick={backToMap}>
                <MapTrifold size={19} weight="light" />
                <span>回到主页</span>
              </button>
              <button className="nav-link" type="button" onClick={() => setIndexOpen(true)}>
                <Archive size={19} weight="light" />
                <span>档案目录</span>
              </button>
            </div>
            <div className="private-label">
              <span>本地私人档案</span>
              <small>{new Date().toLocaleDateString("zh-CN")}</small>
            </div>
          </nav>
          <ProvinceRoom
            place={openProvince}
            memories={provinceMemories}
            archiveMemory={archiveMemory}
            onBackToMap={backToMap}
            onOpenMemory={(id) => {
              setSelectedId(id);
              setArchiveOpen(true);
            }}
            onCloseArchive={() => setArchiveOpen(false)}
            onWrite={writeInProvince}
            onEdit={openEditMemory}
          />
        </>
      ) : (
        <section className={leaving ? "map-stage map-stage--carousel is-leaving" : "map-stage map-stage--carousel"}>
          <div className="atlas-world" aria-hidden="true">
            <img className={pane.show === "a" ? "is-on" : undefined} src={pane.a.src} alt="" />
            <img className={pane.show === "b" ? "is-on" : undefined} src={pane.b.src} alt="" />
            <div className="atlas-world__veil" />
          </div>
          <p className="cover-gate__logo atlas-menu">人生地图</p>
          <button className="atlas-map-btn" type="button" onClick={openMap}>
            MAP
          </button>
          <div className="atlas-hero">
            <p className={currentRoom.tone === "dusk" ? "atlas-kicker atlas-kicker--light" : "atlas-kicker"}>
              中国
            </p>
            <h1 className={currentRoom.tone === "dusk" ? "atlas-title atlas-title--light" : "atlas-title"}>
              {currentRoom.shortName}
            </h1>
            <button
              className={currentRoom.tone === "dusk" ? "atlas-enter atlas-enter--light" : "atlas-enter"}
              type="button"
              onClick={() =>
                goToProvince(provincePlace(currentRoom.shortName), currentMemory?.id)
              }
            >
              走进去
            </button>
          </div>
          <nav className="atlas-legend" aria-label="各省">
            {rooms.map((room) => (
              <button
                key={room.shortName}
                className={
                  room.shortName === currentRoom.shortName
                    ? "is-here"
                    : writtenNames.has(room.shortName)
                      ? "is-lit"
                      : undefined
                }
                type="button"
                onClick={() => jumpToRoom(room.shortName)}
              >
                {room.shortName}
              </button>
            ))}
          </nav>
          <button className="round-add atlas-add" type="button" onClick={() => openNewMemory()} aria-label="保存新的记忆">
            <Plus size={20} weight="light" />
          </button>
        </section>
      )}
      {editorOpen && (
        <MemoryEditor
          initialMemory={editorMemory}
          onClose={() => setEditorOpen(false)}
          onSave={saveMemory}
          onDelete={deleteMemory}
        />
      )}
      {indexOpen && (
        <ArchiveIndex
          memories={visibleMemories}
          onClose={() => setIndexOpen(false)}
          onSelect={openMemoryFromIndex}
        />
      )}
      {toast && (
        <div className="toast" role="status">
          {toast}
        </div>
      )}
    </main>
      )}
      {showCover && <CoverGate fading={coverFading} onEnter={enterBook} rootRef={coverRef} />}

      {mapOpen && (
        <div className={`atlas-map-overlay ${mapEntering ? "is-entering" : "is-open"}`} role="dialog" aria-modal="true" aria-label="中国地图">
          <div className="atlas-map-frame">
            <header className="atlas-map-header">
              <p className="atlas-map-title">人生地图</p>
              <button className="atlas-map-close" type="button" onClick={closeMap} aria-label="关闭地图">
                <X size={20} weight="light" />
              </button>
            </header>
            <div className="atlas-map-canvas">
              <Suspense fallback={<div className="life-map" aria-hidden="true" />}>
                <ClientLifeMap
                  memories={visibleMemories}
                  selectedMemory={null}
                  onSelectMemory={() => {}}
                  onSelectProvince={(place) => {
                    closeMap();
                    goToProvince(place);
                  }}
                  layoutKey="map-overlay"
                />
              </Suspense>
            </div>
            <p className="atlas-map-caption">有记忆的地方，像茶渍一样留着温度</p>
          </div>
        </div>
      )}
    </>
  );
}
