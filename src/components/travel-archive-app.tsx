import { useCallback, useEffect, useMemo, useRef, useState, lazy, Suspense } from "react";
import { Archive, CaretRight, DownloadSimple, HardDrives, MapTrifold, Plus, Question, X } from "@phosphor-icons/react";
import { MemoryEditor } from "./memory-editor";
import { GuideSheet } from "./guide-sheet";
import { StorageDirectorySheet } from "./storage-directory-sheet";
import { OnboardingPlaces } from "./onboarding-places";
import { RetrospectionEditor } from "./retrospection-editor";
import { ProvinceRoom } from "./province-room";
import { TransitionDirector } from "./transition-director";
import { useTransitionDirector } from "./use-transition-director";
import { readVisualSkin, VISUAL_SKIN_STORAGE_KEY, type VisualSkin } from "./visual-skin";
import { memoryRepository, SEED_MEMORIES, type ArchiveStatus } from "@/data/memory-repository";
import type { Memory, MemoryDraft } from "@/data/types";
import type { NativeCommitReceipt } from "@/data/native-archive";
import { shortProvinceName, provincePlace, type ProvincePlace } from "@/data/place";
import { allProvinceRooms } from "@/data/province-rooms";
import { buildLifeStats, recallCandidate } from "@/domain/memory-insights";
import {
  hasCompletedOnboarding,
  initialGate,
  markOnboardingComplete,
  readVisitedProvinceNames,
  shouldEnterExistingLife,
  writeLastGate,
  writeVisitedProvinceNames,
} from "@/domain/onboarding";

const ClientLifeMap = lazy(() =>
  import("./client-life-map").then((module) => ({ default: module.ClientLifeMap })),
);

const EDITION_02_ATMOSPHERE = "/assets/atmosphere-afternoon-atlas.jpg";
type Gate = "cover" | "wait" | "onboarding" | "map" | "open";
type OnboardingStage = "places" | "entry";

function placeFromMemory(memory: Memory): ProvincePlace {
  return {
    province: memory.province,
    shortName: shortProvinceName(memory.province),
    lat: memory.lat,
    lng: memory.lng,
  };
}

function blankMemoryForPlace(place?: ProvincePlace, city = ""): MemoryDraft {
  return {
    city,
    province: place?.province || "",
    country: "中国",
    lat: place?.lat ?? 35,
    lng: place?.lng ?? 104,
    date: "",
    dateLabel: "",
    title: "",
    oneLine: "",
    chapter: "",
    story: "",
    reflection: "",
    subjectiveEvaluation: "",
    evaluationReason: "",
    selfState: "",
    tags: [],
    people: [],
    emotion: [],
    cover: "",
    coverOriginal: "",
  };
}

function ArchiveIndex({
  memories,
  onClose,
  onSelect,
  onDelete,
  onExport,
}: {
  memories: Memory[];
  onClose: () => void;
  onSelect: (id: string) => void;
  onDelete: (id: string) => void;
  onExport: () => void;
}) {
  const stats = buildLifeStats(memories);
  const recall = recallCandidate(memories);
  const closeButtonRef = useRef<HTMLButtonElement | null>(null);
  useEffect(() => {
    closeButtonRef.current?.focus();
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [onClose]);
  return (
    <div className="dialog-backdrop" role="presentation" onMouseDown={onClose}>
      <section
        className="index-dialog"
        role="dialog"
        aria-modal="true"
        aria-labelledby="archive-index-title"
        onMouseDown={(event) => event.stopPropagation()}
      >
        <header className="dialog-header">
          <div>
            <p className="eyebrow">我的档案目录</p>
            <h2 id="archive-index-title">留下的人生瞬间</h2>
          </div>
          <div className="dialog-header__tools">
            <button className="text-action" type="button" onClick={onExport}>
              <DownloadSimple size={16} weight="light" />
              导出备份
            </button>
            <button ref={closeButtonRef} className="icon-button" type="button" onClick={onClose} aria-label="关闭档案目录">
              <X size={22} weight="light" />
            </button>
          </div>
        </header>
        <div className="archive-life-summary" aria-label="人生地图阶段记录">
          <p>
            <strong>{stats.moments}</strong>
            <span>个瞬间</span>
          </p>
          <p>
            <strong>{stats.cities}</strong>
            <span>座城市</span>
          </p>
          <p>
            <strong>{stats.lifeStates}</strong>
            <span>种人生状态</span>
          </p>
        </div>
        {recall ? (
          <button className="recall-card" type="button" onClick={() => onSelect(recall.id)}>
            <span>溯 · 再遇见{recall.dateLabel}的自己</span>
            <strong>{recall.oneLine || recall.title}</strong>
          </button>
        ) : null}
        <div className="archive-index-list">
          {memories.length === 0 ? (
            <p className="archive-index-empty">这一本还是白的。</p>
          ) : (
            [...memories].reverse().map((memory) => (
              <div key={memory.id} className="archive-index-row">
                <button type="button" onClick={() => onSelect(memory.id)}>
                  <span className="archive-index-date">{memory.dateLabel}</span>
                  <strong>{memory.city}</strong>
                  <span>{memory.title}</span>
                </button>
                <button
                  className="archive-index-drop"
                  type="button"
                  aria-label={`拿掉${memory.city}`}
                  onClick={() => onDelete(memory.id)}
                >
                  拿掉
                </button>
              </div>
            ))
          )}
        </div>
      </section>
    </div>
  );
}

function SideRail({
  active,
  ownerName,
  onMap,
  onPages,
  onIndex,
  onStorage,
  onWrite,
  onGuide,
}: {
  active: "map" | "pages" | "room";
  ownerName?: string;
  onMap: () => void;
  onPages?: () => void;
  onIndex: () => void;
  onStorage: () => void;
  onWrite: () => void;
  onGuide: () => void;
}) {
  return (
    <nav className="side-rail" aria-label="主要导航">
      <div className="wordmark">
        <span className="wordmark__default">人生地图</span>
        <small className="wordmark__default">TRAVEL ARCHIVE</small>
        <span className="wordmark__archive" aria-hidden="true">
          目录
        </span>
        <small className="wordmark__archive" aria-hidden="true">
          INDEX
        </small>
      </div>
      <div className="nav-links">
        <button
          className={active === "map" ? "nav-link nav-link--active" : "nav-link"}
          type="button"
          onClick={onMap}
          aria-label="中国地图"
          title="中国地图"
        >
          <MapTrifold size={19} weight="light" />
          <span>中国地图</span>
        </button>
        {onPages ? (
          <button
            className={active === "pages" ? "nav-link nav-link--active" : "nav-link"}
            type="button"
            onClick={onPages}
            aria-label="翻开各省"
            title="翻开各省"
          >
            <CaretRight size={19} weight="light" />
            <span>翻开各省</span>
          </button>
        ) : null}
        <button className="nav-link" type="button" onClick={onIndex} aria-label="瞬间目录" title="瞬间目录">
          <Archive size={19} weight="light" />
          <span>瞬间目录</span>
        </button>
        <button className="nav-link" type="button" onClick={onStorage} aria-label="存储目录" title="存储目录">
          <HardDrives size={19} weight="light" />
          <span>存储目录</span>
        </button>
        <button className="nav-link" type="button" onClick={onWrite} aria-label="捕捉瞬间" title="捕捉瞬间">
          <Plus size={19} weight="light" />
          <span>捕捉瞬间</span>
        </button>
        <button className="nav-link" type="button" onClick={onGuide} aria-label="使用指南" title="使用指南">
          <Question size={19} weight="light" />
          <span>使用指南</span>
        </button>
      </div>
      <div className="private-label">
        <span>{ownerName ? `${ownerName}的人生地图` : "本地私人档案"}</span>
        <small>写下的瞬间会留在这台设备</small>
      </div>
    </nav>
  );
}

function SkinEditionControl({ skin, onOpen }: { skin: VisualSkin; onOpen: () => void }) {
  const edition = skin === "archive" ? "01" : "02";
  const name = skin === "archive" ? "纸本叙事" : "影像地图";
  return (
    <button className="skin-edition-control" type="button" onClick={onOpen}>
      <small>装帧 {edition}</small>
      <span>{name}</span>
      <b>翻到装帧页</b>
    </button>
  );
}

function SkinEditionSheet({
  skin,
  onClose,
  onSelect,
}: {
  skin: VisualSkin;
  onClose: () => void;
  onSelect: (skin: VisualSkin) => void;
}) {
  const sheetRef = useRef<HTMLElement | null>(null);

  useEffect(() => {
    const background = Array.from(
      document.querySelectorAll<HTMLElement>(".cover-gate, .cover-wait, .skin-edition-control"),
    );
    background.forEach((element) => element.setAttribute("inert", ""));
    sheetRef.current?.focus();

    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
    };
    window.addEventListener("keydown", closeOnEscape);
    return () => {
      window.removeEventListener("keydown", closeOnEscape);
      background.forEach((element) => element.removeAttribute("inert"));
      window.requestAnimationFrame(() => {
        document.querySelector<HTMLButtonElement>(".skin-edition-control")?.focus();
      });
    };
  }, [onClose]);

  return (
    <div className="skin-edition-backdrop" role="presentation" onMouseDown={onClose}>
      <section
        ref={sheetRef}
        className="skin-edition-sheet"
        role="dialog"
        aria-modal="true"
        aria-labelledby="skin-edition-title"
        tabIndex={-1}
        onMouseDown={(event) => event.stopPropagation()}
      >
        <header className="skin-edition-sheet__header">
          <div>
            <small>THE WAY IN</small>
            <h2 id="skin-edition-title">选择这一次如何打开</h2>
          </div>
          <button type="button" onClick={onClose} aria-label="合上装帧页">
            <X size={20} weight="light" />
          </button>
        </header>
        <div className="skin-edition-sheet__options">
          <button
            className="skin-edition-card skin-edition-card--archive"
            type="button"
            aria-pressed={skin === "archive"}
            onClick={() => onSelect("archive")}
          >
            <small>EDITION 01</small>
            <strong>纸本叙事</strong>
            <p>照片退后，让故事和时间先显影。</p>
            <span>{skin === "archive" ? "当前装帧" : "以此重新打开"}</span>
          </button>
          <button
            className="skin-edition-card skin-edition-card--realist"
            type="button"
            aria-pressed={skin === "realist"}
            onClick={() => onSelect("realist")}
          >
            <small>EDITION 02</small>
            <strong>影像地图</strong>
            <p>照片是地点的温度，地图是记忆的索引。</p>
            <span>{skin === "realist" ? "当前装帧" : "以此重新打开"}</span>
          </button>
        </div>
        <p className="skin-edition-sheet__note">
          更换装帧后，这本档案会合上，你需要从扉页重新进入。
        </p>
      </section>
    </div>
  );
}

function WorldChange({
  memory,
  stats,
  action,
  onOpen,
  onClose,
  onContinue,
}: {
  memory: Memory;
  stats: ReturnType<typeof buildLifeStats>;
  action: "created" | "updated";
  onOpen: () => void;
  onClose: () => void;
  onContinue: () => void;
}) {
  return (
    <aside className="world-change" aria-live="polite">
      <button
        className="world-change__close"
        type="button"
        onClick={onClose}
        aria-label="收起地图变化"
      >
        <X size={16} weight="light" />
      </button>
      <p className="eyebrow">{action === "created" ? "你的世界发生了变化" : "这一页已经更新"}</p>
      <h2>{action === "created" ? `${memory.city}，亮起来了。` : `${memory.city}，已经更新。`}</h2>
      <p>{memory.oneLine || memory.title}</p>
      <dl>
        <div>
          <dt>瞬间</dt>
          <dd>{stats.moments}</dd>
        </div>
        <div>
          <dt>城市</dt>
          <dd>{stats.cities}</dd>
        </div>
        <div>
          <dt>人生状态</dt>
          <dd>{stats.lifeStates}</dd>
        </div>
      </dl>
      <button className="text-action" type="button" onClick={onOpen}>
        回看这一瞬
      </button>
      <div className="world-change__continue">
        <p>是否继续写下一篇？</p>
        <button className="primary-action" type="button" onClick={onContinue}>
          继续写下一篇
        </button>
        <button className="secondary-button" type="button" onClick={onClose}>
          先看看地图
        </button>
      </div>
    </aside>
  );
}

function DeleteAsk({
  memory,
  onKeep,
  onDrop,
}: {
  memory: Memory;
  onKeep: () => void;
  onDrop: () => void;
}) {
  return (
    <div className="dialog-backdrop" role="presentation" onMouseDown={onKeep}>
      <section
        className="confirm-dialog"
        role="dialog"
        aria-modal="true"
        onMouseDown={(event) => event.stopPropagation()}
      >
        <p className="eyebrow">从纸上拿掉</p>
        <h2>{memory.city || memory.title || "这一页"}</h2>
        <p>拿掉以后，这一页不会再出现。示例也会真正走开。</p>
        <footer className="dialog-actions">
          <button className="secondary-button" type="button" onClick={onKeep}>
            留着
          </button>
          <button className="danger-button" type="button" onClick={onDrop}>
            拿掉
          </button>
        </footer>
      </section>
    </div>
  );
}

function CoverGate({
  fading,
  onEnter,
  rootRef,
  visualSkin,
}: {
  fading?: boolean;
  onEnter: () => void;
  rootRef: { current: HTMLDivElement | null };
  visualSkin: VisualSkin;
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
        {visualSkin === "archive" ? (
          <div className="cover-gate__visual" aria-hidden="true">
            <img src={EDITION_02_ATMOSPHERE} alt="" />
            <i />
          </div>
        ) : null}
        <i className="archive-light archive-light--cover" aria-hidden="true" />
        <div className="cover-gate__brand">
          <p className="cover-gate__logo">人生地图</p>
          <small>{visualSkin === "realist" ? "LIFE ATLAS" : "LIFE ATLAS · 私人记忆档案"}</small>
        </div>
        {visualSkin === "archive" ? (
          <>
            <p className="cover-gate__folio cover-gate__folio--left" aria-hidden="true">
              目<br />录
            </p>
            <p className="cover-gate__folio cover-gate__folio--right" aria-hidden="true">
              地<br />图
            </p>
            <div className="cover-gate__epigraph">
              <p>有些地方离开以后，</p>
              <p>才开始在记忆里慢慢显影。</p>
            </div>
          </>
        ) : null}
        <span className="cover-gate__enter">
          {visualSkin === "realist" ? "进入地图" : "翻开"}
          <b aria-hidden="true">{visualSkin === "realist" ? "→" : "↓"}</b>
        </span>
        {visualSkin === "archive" ? (
          <div className="cover-gate__registry" aria-hidden="true">
            <span>LIFE ARCHIVE</span>
            <small>纸还合着，你要自己掀开。</small>
          </div>
        ) : null}
      </div>
    </div>
  );
}

function CoverWait({
  lit,
  ready,
  progress,
  onContinue,
  archive,
  ownerDraft,
  onOwnerDraft,
  archivePathDraft,
  onChooseArchivePath,
  onReconnectArchive,
  busy,
  error,
  visualSkin,
}: {
  lit?: boolean;
  ready: boolean;
  progress: number;
  onContinue: () => void;
  archive: ArchiveStatus;
  ownerDraft: string;
  onOwnerDraft: (value: string) => void;
  archivePathDraft: string;
  onChooseArchivePath: () => void;
  onReconnectArchive: () => void;
  busy: boolean;
  error: string;
  visualSkin: VisualSkin;
}) {
  const nativeSetup = archive.mode === "native" && archive.needsSetup;
  const nativeReconnect = archive.mode === "native" && archive.needsReconnect;
  const nativeReturning = archive.mode === "native" && archive.connected;
  const realistStatus = ready
    ? nativeReturning
      ? `${archive.ownerName}，欢迎回到你的人生地图`
      : nativeSetup
        ? "这张地图，从你的名字开始"
        : "地图已经亮起"
    : progress < 48
      ? "整理影像"
      : progress < 82
        ? "展开地图"
        : "点亮去过的地方";

  return (
    <div className={lit ? "cover-wait is-on" : "cover-wait"}>
      <div className="cover-wait__visual" aria-hidden="true">
        <img src={EDITION_02_ATMOSPHERE} alt="" />
        <i />
      </div>
      <p className="cover-gate__logo">人生地图</p>
      <div className="cover-wait__body">
        <p className="cover-wait__line">
          {visualSkin === "realist" ? realistStatus : "纸正在展开。"}
        </p>
        {nativeSetup ? (
          <section className="cover-wait__identity" aria-label="建立本地人生档案">
            <label htmlFor="life-atlas-owner-name">你的名字是</label>
            <input
              id="life-atlas-owner-name"
              value={ownerDraft}
              maxLength={24}
              autoComplete="name"
              autoFocus
              onChange={(event) => onOwnerDraft(event.target.value)}
              onKeyDown={(event) => {
                if (event.key === "Enter" && ready && ownerDraft.trim() && !busy) onContinue();
              }}
              placeholder="名字或昵称"
            />
            <div className="cover-wait__archive-path">
              <span>档案将保存在</span>
              <strong>{archivePathDraft || archive.defaultArchivePath || "文稿 / 人生地图 / 我的人生档案"}</strong>
              <button type="button" onClick={onChooseArchivePath}>更换位置</button>
            </div>
            <button className="cover-wait__open-existing" type="button" onClick={onReconnectArchive}>
              已经有本地档案？打开原档案
            </button>
          </section>
        ) : nativeReconnect ? (
          <section className="cover-wait__identity">
            <p>{archive.ownerName ? `${archive.ownerName} 的原档案暂未连接` : "原档案暂未连接"}</p>
            <button type="button" onClick={onReconnectArchive}>选择原档案文件夹</button>
          </section>
        ) : nativeReturning ? (
          <p className="cover-wait__returning-note">
            {archive.lastCommitAt
              ? `上次保存：${new Date(archive.lastCommitAt).toLocaleString("zh-CN", { hour12: false })}`
              : "你的本地档案已经连接"}
          </p>
        ) : null}
        {visualSkin === "archive" ? (
          <ol className="cover-wait__guide">
            <li>远看，是一整张。</li>
            <li>点到的，会停住。</li>
            <li>其余的，自己翻过去。</li>
            <li>近了，再走进去。</li>
          </ol>
        ) : (
          <ol className="cover-wait__guide cover-wait__guide--realist">
            <li><b>01</b><span>选择省份，先点亮去过的地方</span></li>
            <li><b>02</b><span>进入城市，查看或整理档案</span></li>
            <li><b>03</b><span>写下瞬间，让地图随之点亮</span></li>
          </ol>
        )}
        <div className="cover-wait__track" aria-hidden="true">
          <i
            className="cover-wait__bar"
            style={
              progress > 20 ? { transform: `scaleX(${Math.min(progress, 100) / 100})` } : undefined
            }
          />
        </div>
        {error ? <p className="cover-wait__error" role="alert">{error}</p> : null}
        {ready && !nativeReconnect ? (
          <button
            className="cover-wait__go is-ready"
            type="button"
            disabled={busy || (nativeSetup && !ownerDraft.trim())}
            onClick={onContinue}
          >
            {busy ? "正在建立档案" : nativeSetup ? "启程" : visualSkin === "realist" ? "查看地图" : "启程"}
          </button>
        ) : (
          <span className="cover-wait__hold" aria-hidden="true" />
        )}
      </div>
    </div>
  );
}

function decodeSrc(src: string) {
  return new Promise<void>((resolve) => {
    const image = new Image();
    image.onload = () => {
      image
        .decode()
        .then(() => resolve())
        .catch(() => resolve());
    };
    image.onerror = () => resolve();
    image.src = src;
  });
}

export function TravelArchiveApp() {
  const { transition, directTransition } = useTransitionDirector();
  const [memories, setMemories] = useState<Memory[]>(SEED_MEMORIES);
  const [selectedId, setSelectedId] = useState<string | null>(
    SEED_MEMORIES[SEED_MEMORIES.length - 1]?.id ?? null,
  );
  const [loading, setLoading] = useState(true);
  const [editorMemory, setEditorMemory] = useState<Memory | MemoryDraft | undefined>(undefined);
  const [editorOpen, setEditorOpen] = useState(false);
  const [retrospectMemory, setRetrospectMemory] = useState<Memory | null>(null);
  const [indexOpen, setIndexOpen] = useState(false);
  const [pendingDelete, setPendingDelete] = useState<Memory | null>(null);
  const [gate, setGate] = useState<Gate>("cover");
  const [archiveStatus, setArchiveStatus] = useState<ArchiveStatus>({
    mode: "local",
    persistent: false,
    folderBound: false,
    folderSupported: false,
    folderName: "",
    personalCount: 0,
  });
  const [ownerDraft, setOwnerDraft] = useState("");
  const [archivePathDraft, setArchivePathDraft] = useState("");
  const [archiveSetupBusy, setArchiveSetupBusy] = useState(false);
  const [archiveSetupError, setArchiveSetupError] = useState("");
  const enteringRef = useRef(false);
  const coverRef = useRef<HTMLDivElement | null>(null);
  const wantMapRef = useRef(false);
  const viewRef = useRef({
    gate: "cover" as Gate,
    province: null as string | null,
    archive: false,
  });
  const [examplesHidden, setExamplesHidden] = useState(false);
  const [toast, setToast] = useState("");
  const [openProvince, setOpenProvince] = useState<ProvincePlace | null>(null);
  const [archiveOpen, setArchiveOpen] = useState(false);
  const [leaving, setLeaving] = useState(false);
  const [slide, setSlide] = useState(0);
  const [held, setHeld] = useState(false);
  const [coverFading, setCoverFading] = useState(false);
  const [warmed, setWarmed] = useState(false);
  const [waitProgress, setWaitProgress] = useState(0);
  const [preheat, setPreheat] = useState(false);
  const [titleOn, setTitleOn] = useState(true);
  const [shownName, setShownName] = useState("");
  const [shownTone, setShownTone] = useState("");
  const [mapFocus, setMapFocus] = useState<string | null>(null);
  const [worldChange, setWorldChange] = useState<Memory | null>(null);
  const [worldChangeAction, setWorldChangeAction] = useState<"created" | "updated">("created");
  const [visualSkin, setVisualSkin] = useState<VisualSkin>(readVisualSkin);
  const [skinEditionOpen, setSkinEditionOpen] = useState(false);
  const [guideOpen, setGuideOpen] = useState(false);
  const [storageDirectoryOpen, setStorageDirectoryOpen] = useState(false);
  const [storageReceipts, setStorageReceipts] = useState<NativeCommitReceipt[]>([]);
  const [onboardingStage, setOnboardingStage] = useState<OnboardingStage>("places");
  const [onboardingReplay, setOnboardingReplay] = useState(false);
  const [visitedProvinceNames, setVisitedProvinceNames] = useState<Set<string>>(
    () => new Set(readVisitedProvinceNames()),
  );

  const hasPersonalMemories = memories.some((memory) => !memory.isExample);
  const visibleMemories = useMemo(() => {
    if (examplesHidden && hasPersonalMemories) {
      return memories.filter((memory) => !memory.isExample);
    }
    return memories;
  }, [examplesHidden, hasPersonalMemories, memories]);

  const rooms = useMemo(() => allProvinceRooms(), []);
  const writtenNames = useMemo(() => {
    const names = new Set(visitedProvinceNames);
    visibleMemories.forEach((memory) => names.add(shortProvinceName(memory.province)));
    return names;
  }, [visibleMemories, visitedProvinceNames]);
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
  const lifeStats = useMemo(() => buildLifeStats(visibleMemories), [visibleMemories]);
  const provinceMemories = useMemo(() => {
    if (!openProvince) return [];
    return visibleMemories.filter(
      (memory) => shortProvinceName(memory.province) === openProvince.shortName,
    );
  }, [openProvince, visibleMemories]);
  const archiveMemory = archiveOpen
    ? provinceMemories.find((memory) => memory.id === selectedId) ||
      provinceMemories[provinceMemories.length - 1] ||
      null
    : null;
  const onboardingDraft = useMemo(() => {
    const first = rooms.find((room) => visitedProvinceNames.has(room.shortName));
    return blankMemoryForPlace(first ? provincePlace(first.shortName) : undefined);
  }, [rooms, visitedProvinceNames]);

  const refreshMemories = async (preferredId?: string) => {
    const next = await memoryRepository.list();
    setMemories(next);
    const personal = next.filter((memory) => !memory.isExample);
    const hideExamples =
      localStorage.getItem("travelarchive.examples.hidden") === "true" && personal.length > 0;
    const visible = hideExamples ? personal : next;
    setSelectedId(preferredId || visible[visible.length - 1]?.id || null);
    setLoading(false);
    void memoryRepository
      .status()
      .then((status) => {
        setArchiveStatus(status);
        if (status.mode === "native" && status.visitedProvinceNames) {
          setVisitedProvinceNames(new Set(status.visitedProvinceNames.map(shortProvinceName)));
        }
      })
      .catch(() => undefined);
  };

  useEffect(() => {
    setExamplesHidden(localStorage.getItem("travelarchive.examples.hidden") === "true");
    void (async () => {
      try {
        const status = await memoryRepository.status();
        setArchiveStatus(status);
        setArchivePathDraft(status.defaultArchivePath || "");
        if (status.mode === "native" && status.visitedProvinceNames) {
          setVisitedProvinceNames(new Set(status.visitedProvinceNames.map(shortProvinceName)));
        }
        if (status.mode === "native" && status.connected) {
          enteringRef.current = true;
          setWaitProgress(20);
          setGate("wait");
        } else {
          setGate(status.mode === "native" ? "cover" : initialGate());
        }
        await refreshMemories();
      } catch (error) {
        setLoading(false);
        setGate("cover");
        setArchiveSetupError(
          error instanceof Error
            ? `本地档案暂时无法读取：${error.message}`
            : "本地档案暂时无法读取，请重新选择原档案目录",
        );
      }
    })();
  }, []);

  useEffect(() => {
    localStorage.setItem("travelarchive.examples.hidden", String(examplesHidden));
  }, [examplesHidden]);

  useEffect(() => {
    document.documentElement.dataset.visualSkin = visualSkin;
    try {
      localStorage.setItem(VISUAL_SKIN_STORAGE_KEY, visualSkin);
    } catch {
      /* ignore */
    }
    return () => {
      delete document.documentElement.dataset.visualSkin;
    };
  }, [visualSkin]);

  useEffect(() => {
    if (gate === "wait" || gate === "onboarding" || gate === "cover") return;
    writeLastGate(gate);
  }, [gate]);

  useEffect(() => {
    const flush = () => {
      void memoryRepository.flush();
    };
    const onHide = () => {
      if (document.visibilityState === "hidden") flush();
    };
    window.addEventListener("pagehide", flush);
    document.addEventListener("visibilitychange", onHide);
    return () => {
      window.removeEventListener("pagehide", flush);
      document.removeEventListener("visibilitychange", onHide);
    };
  }, []);

  useEffect(() => {
    if (!toast) return undefined;
    const timer = window.setTimeout(() => setToast(""), 4200);
    return () => window.clearTimeout(timer);
  }, [toast]);

  viewRef.current = {
    gate,
    province: openProvince?.shortName || null,
    archive: archiveOpen,
  };

  useEffect(() => {
    if (!history.state?.atlas) history.replaceState({ atlas: 1 }, "");
    const onPop = () => {
      history.pushState({ atlas: 1 }, "");
      const now = viewRef.current;
      if (now.archive) {
        directTransition("page", () => setArchiveOpen(false));
        return;
      }
      if (now.province) {
        directTransition("page", () => {
          setOpenProvince(null);
          setArchiveOpen(false);
          setLeaving(false);
          setGate("open");
        });
        return;
      }
      if (now.gate === "open") {
        directTransition("page", () => setGate("map"));
        return;
      }
      if (now.gate === "map" || now.gate === "wait") {
        directTransition("dissolve", () => {
          enteringRef.current = false;
          delete document.documentElement.dataset.entered;
          wantMapRef.current = false;
          setWarmed(false);
          setWaitProgress(0);
          setGate("cover");
        });
      }
    };
    window.addEventListener("popstate", onPop);
    return () => window.removeEventListener("popstate", onPop);
  }, [directTransition]);

  useEffect(() => {
    if (gate !== "open" || openProvince || held) return undefined;
    const timer = window.setTimeout(() => {
      setSlide((index) => index + 1);
    }, 14000);
    return () => window.clearTimeout(timer);
  }, [gate, openProvince, held, slide]);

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

  useEffect(() => {
    const room = pane.show === "a" ? pane.a : pane.b;
    setTitleOn(false);
    const timer = window.setTimeout(() => {
      setShownName(room.shortName);
      setShownTone(room.tone);
      window.requestAnimationFrame(() => setTitleOn(true));
    }, 30);
    return () => window.clearTimeout(timer);
  }, [pane.show, pane.a, pane.b]);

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
    setLeaving(false);
  };

  const goToProvince = (place: ProvincePlace, memoryId?: string) => {
    if (openProvince) {
      directTransition("page", () => enterProvince(place, memoryId));
      return;
    }
    if (leaving) return;
    directTransition("page", () => enterProvince(place, memoryId));
  };

  const openMap = () => {
    directTransition("page", () => {
      setOpenProvince(null);
      setLeaving(false);
      setGate("map");
    });
  };

  const turnFromMap = () => {
    directTransition("page", () => {
      setHeld(false);
      setGate("open");
    });
  };

  const stayOnCarousel = (shortName: string) => {
    directTransition("page", () => {
      jumpToRoom(shortName);
      setHeld(true);
      setGate("open");
    });
  };

  const enterBook = useCallback(() => {
    if (enteringRef.current) return;
    enteringRef.current = true;
    setWaitProgress(20);
    setWarmed(false);
    setCoverFading(true);
    setGate("wait");
    window.setTimeout(() => setCoverFading(false), visualSkin === "realist" ? 1100 : 4200);
  }, [visualSkin]);

  const continueToMap = async () => {
    if (!warmed) return;
    let resolvedStatus = archiveStatus;
    if (archiveStatus.mode === "native" && archiveStatus.needsSetup) {
      setArchiveSetupBusy(true);
      setArchiveSetupError("");
      try {
        const status = await memoryRepository.createNativeArchive(
          ownerDraft,
          archivePathDraft || undefined,
        );
        resolvedStatus = status;
        setArchiveStatus(status);
        await refreshMemories();
      } catch (error) {
        setArchiveSetupError(error instanceof Error ? error.message : String(error));
        setArchiveSetupBusy(false);
        return;
      }
      setArchiveSetupBusy(false);
    }
    directTransition("dissolve", () => {
      const returningUser = shouldEnterExistingLife({
        native: resolvedStatus.mode === "native",
        localCompleted: hasCompletedOnboarding(),
        nativeOnboardingComplete: resolvedStatus.onboardingComplete,
        nativePersonalCount: resolvedStatus.personalCount,
      });
      if (returningUser) {
        setGate("map");
        return;
      }
      setOnboardingReplay(false);
      setOnboardingStage("places");
      setGate("onboarding");
    });
  };

  const chooseArchivePath = async () => {
    const selected = await memoryRepository.chooseNativeArchiveDirectory(
      archivePathDraft || archiveStatus.defaultArchivePath,
    );
    if (selected) setArchivePathDraft(selected);
  };

  const reconnectArchive = async () => {
    setArchiveSetupBusy(true);
    setArchiveSetupError("");
    try {
      const selected = await memoryRepository.chooseNativeArchiveDirectory(archiveStatus.archivePath);
      if (!selected) return;
      const status = await memoryRepository.openNativeArchive(selected);
      setArchiveStatus(status);
      await refreshMemories();
    } catch (error) {
      setArchiveSetupError(error instanceof Error ? error.message : String(error));
    } finally {
      setArchiveSetupBusy(false);
    }
  };

  const chooseVisualSkin = (nextSkin: VisualSkin) => {
    if (nextSkin === visualSkin) {
      setSkinEditionOpen(false);
      setGuideOpen(false);
      return;
    }
    directTransition("paper", () => {
      setVisualSkin(nextSkin);
      setSkinEditionOpen(false);
      setGuideOpen(false);
      enteringRef.current = false;
      delete document.documentElement.dataset.entered;
      setCoverFading(false);
      setWarmed(false);
      setWaitProgress(0);
      setPreheat(false);
      setOpenProvince(null);
      setArchiveOpen(false);
      setGate("cover");
    });
  };

  const toggleVisitedProvince = (shortName: string) => {
    setVisitedProvinceNames((current) => {
      const next = new Set(current);
      if (next.has(shortName)) next.delete(shortName);
      else next.add(shortName);
      return next;
    });
  };

  const continueOnboardingPlaces = async () => {
    let persisted: string[];
    try {
      persisted = await memoryRepository.setVisitedProvinceNames(visitedProvinceNames);
    } catch {
      setToast("去过的地方还没有写进本地档案，请再试一次");
      return;
    }
    setVisitedProvinceNames(new Set(persisted.map(shortProvinceName)));
    if (onboardingReplay) {
      directTransition("dissolve", () => {
        setOnboardingReplay(false);
        setGate("map");
        setToast("去过的地方已经更新");
      });
      return;
    }
    directTransition("paper", () => setOnboardingStage("entry"));
  };

  const replayOnboarding = () => {
    directTransition("dissolve", () => {
      setGuideOpen(false);
      setOnboardingReplay(true);
      setOnboardingStage("places");
      setGate("onboarding");
    });
  };

  useEffect(() => {
    if (gate !== "wait") return undefined;
    let cancelled = false;
    let loaded = false;
    setWarmed(false);
    setWaitProgress((value) => Math.max(20, value));
    const start = Date.now();
    const min = visualSkin === "realist" ? 2400 : 7200;
    const names = rooms.map((room) => room.shortName).join("");

    const tick = window.setInterval(() => {
      if (cancelled) return;
      const elapsed = Date.now() - start;
      if (elapsed >= 12000) loaded = true;
      if (!loaded) {
        setWaitProgress(Math.max(20, Math.min(92, 20 + (elapsed / min) * 72)));
        return;
      }
      if (elapsed >= min) {
        setWaitProgress(100);
        setWarmed(true);
        window.clearInterval(tick);
        return;
      }
      setWaitProgress(Math.max(20, (elapsed / min) * 100));
    }, 80);

    const yieldPaint = () =>
      new Promise<void>((resolve) => {
        window.requestAnimationFrame(() => {
          window.requestAnimationFrame(() => {
            window.setTimeout(resolve, 48);
          });
        });
      });

    const warm = async () => {
      await yieldPaint();
      if (cancelled) return;
      await Promise.all([
        document.fonts.ready.catch(() => undefined),
        document.fonts
          .load('500 72px "Noto Serif SC"', `${names}人生地图纸正在展开走进去翻过去启程远看一整张`)
          .catch(() => undefined),
        decodeSrc(rooms[0]?.src || ""),
        decodeSrc(rooms[1]?.src || ""),
        decodeSrc(rooms[2]?.src || ""),
      ]);
      await yieldPaint();
      if (cancelled) return;
      await Promise.all([import("./life-map"), import("./client-life-map")]);
      const raw = await fetch("/geography/china-provinces.geojson")
        .then((res) => res.text())
        .catch(() => "");
      await new Promise((resolve) =>
        window.setTimeout(resolve, visualSkin === "realist" ? 220 : 1600),
      );
      if (cancelled) return;
      if (raw) {
        try {
          JSON.parse(raw);
        } catch {
          /* ignore */
        }
      }
      await yieldPaint();
      if (cancelled) return;
      setPreheat(true);
      await new Promise((resolve) =>
        window.setTimeout(resolve, visualSkin === "realist" ? 180 : 720),
      );
      if (cancelled) return;
      loaded = true;
      rooms.slice(3).forEach((room) => {
        void decodeSrc(room.src);
      });
    };

    void warm();

    return () => {
      cancelled = true;
      window.clearInterval(tick);
    };
  }, [gate, rooms, visualSkin]);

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
    directTransition("page", () => {
      setOpenProvince(null);
      setArchiveOpen(false);
      setLeaving(false);
      setGate("map");
    });
  };

  const openNewMemory = (seed?: MemoryDraft) => {
    directTransition("paper", () => {
      setEditorMemory(seed);
      setEditorOpen(true);
    });
  };
  const openEditMemory = () => {
    directTransition("paper", () => {
      setEditorMemory(archiveMemory ?? selectedMemory ?? undefined);
      setEditorOpen(true);
    });
  };
  const closeEditor = () => directTransition("paper", () => setEditorOpen(false));
  const openIndex = () => directTransition("paper", () => setIndexOpen(true));
  const closeIndex = () => directTransition("paper", () => setIndexOpen(false));
  const closeRetrospection = () => directTransition("paper", () => setRetrospectMemory(null));
  const closeDeleteAsk = () => directTransition("paper", () => setPendingDelete(null));
  const returnToCarousel = () => {
    directTransition("page", () => {
      setOpenProvince(null);
      setArchiveOpen(false);
      setLeaving(false);
      setGate("open");
    });
  };
  const openProvinceArchive = (id: string) => {
    directTransition("page", () => {
      setSelectedId(id);
      setArchiveOpen(true);
    });
  };
  const closeProvinceArchive = () => directTransition("page", () => setArchiveOpen(false));
  const openRetrospection = () => {
    if (!archiveMemory) return;
    directTransition("paper", () => setRetrospectMemory(archiveMemory));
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
  const refreshArchiveStatus = async () => {
    try {
      setArchiveStatus(await memoryRepository.status());
    } catch {
      /* storage status is secondary to the map itself */
    }
  };

  const openStorageDirectory = async () => {
    try {
      const [status, receipts] = await Promise.all([
        memoryRepository.status(),
        memoryRepository.receipts(),
      ]);
      setArchiveStatus(status);
      setStorageReceipts(receipts);
      directTransition("paper", () => setStorageDirectoryOpen(true));
    } catch (error) {
      setToast(error instanceof Error ? error.message : "存储目录暂时打不开");
    }
  };

  const renameArchiveOwner = async (name: string) => {
    const status = await memoryRepository.renameOwner(name);
    setArchiveStatus(status);
  };

  const restoreLatestRecovery = async () => {
    const status = await memoryRepository.restoreLatestRecovery();
    setArchiveStatus(status);
    setStorageReceipts(await memoryRepository.receipts());
    await refreshMemories();
  };

  const exportArchive = async () => {
    try {
      await memoryRepository.exportArchive();
      setToast("备份已经下载到这台设备");
    } catch {
      setToast("这一次没能导出，请再试一次");
    }
  };

  const importArchive = async () => {
    const input = document.createElement("input");
    input.type = "file";
    input.accept = "application/json,.json";
    input.addEventListener("change", async () => {
      const file = input.files?.[0];
      if (!file) return;
      try {
        const parsed = JSON.parse(await file.text());
        const result = await memoryRepository.importArchive(parsed);
        markOnboardingComplete();
        setVisitedProvinceNames(new Set(readVisitedProvinceNames()));
        setExamplesHidden(true);
        await refreshMemories();
        await refreshArchiveStatus();
        setGate("map");
        setGuideOpen(false);
        setIndexOpen(false);
        setToast(`已经恢复 ${result.count} 个瞬间`);
      } catch {
        setToast("这份文件不是可恢复的旅行档案");
      }
    });
    input.click();
  };

  const bindArchiveFolder = async () => {
    try {
      const name = await memoryRepository.bindLocalFolder();
      setVisitedProvinceNames(new Set(readVisitedProvinceNames()));
      await refreshMemories();
      await refreshArchiveStatus();
      setToast(name ? `已经写入「${name}」里的旅行档案.json` : "已经写入本地文件夹");
    } catch (error) {
      const message = error instanceof Error ? error.message : "";
      if (/abort|cancel/i.test(message)) return;
      setToast(message || "这个文件夹没能打开");
    }
  };

  const saveMemory = async (memory: MemoryDraft) => {
    const completesOnboarding = gate === "onboarding" && onboardingStage === "entry";
    const action = memory.id ? "updated" : "created";
    try {
      const saved = await memoryRepository.save(memory);
      if (completesOnboarding) {
        markOnboardingComplete();
        try {
          localStorage.setItem("travelarchive.examples.hidden", "true");
        } catch {
          /* ignore */
        }
        setExamplesHidden(true);
      }
      await refreshMemories(saved.id);
      await refreshArchiveStatus();
      const visited = new Set(visitedProvinceNames);
      visited.add(shortProvinceName(saved.province));
      setVisitedProvinceNames(new Set(writeVisitedProvinceNames(visited)));
      void memoryRepository.flush();
      const status = await memoryRepository.status();
      const kept =
        status.mode === "memory"
          ? "这一页先记在这次打开里。请马上导出备份，否则关上就会消失。"
          : "这一页已经写进本地档案。下次打开还会在。";
      directTransition("ink", () => {
        setEditorOpen(false);
        setOpenProvince(null);
        setArchiveOpen(false);
        setLeaving(false);
        setGate("map");
        setMapFocus(`${saved.lat},${saved.lng},6`);
        setWorldChangeAction(action);
        setWorldChange(saved);
        setToast(kept);
      });
    } catch (error) {
      setToast(error instanceof Error ? error.message : "这一页没能写下。请再试一次，或先导出备份。");
    }
  };
  const continueWriting = (memory: Memory) => {
    const place = placeFromMemory(memory);
    directTransition("paper", () => {
      setWorldChange(null);
      setEditorMemory(blankMemoryForPlace(place, memory.city));
      setEditorOpen(true);
    });
  };
  const saveRetrospection = async (text: string) => {
    if (!retrospectMemory) return;
    const saved = await memoryRepository.appendRetrospection(retrospectMemory.id, text);
    await refreshMemories(saved.id);
    directTransition("ink", () => {
      setRetrospectMemory(null);
      setGate("open");
      enterProvince(placeFromMemory(saved), saved.id, true);
      setToast("今天的你，已经写回那一刻。");
    });
  };
  const deleteMemory = async (id: string) => {
    try {
      await memoryRepository.remove(id);
      await refreshMemories();
      directTransition("dissolve", () => {
        setEditorOpen(false);
        setArchiveOpen(false);
        setPendingDelete(null);
        setIndexOpen(false);
        setToast("这一页已经从纸上拿掉");
      });
    } catch {
      setToast("这一页没能拿掉，请再试一次");
    }
  };
  const requestDelete = (id: string) => {
    const memory = memories.find((item) => item.id === id);
    if (!memory) return;
    directTransition("paper", () => setPendingDelete(memory));
  };
  const openMemoryFromIndex = (id: string) => {
    const memory = visibleMemories.find((item) => item.id === id);
    if (!memory) return;
    directTransition("ink", () => {
      enterProvince(placeFromMemory(memory), id, true);
      setIndexOpen(false);
      setGate("open");
    });
  };
  const openMemoryFromMap = (id: string) => {
    const memory = visibleMemories.find((item) => item.id === id);
    if (!memory) return;
    directTransition("ink", () => {
      setGate("open");
      enterProvince(placeFromMemory(memory), id, true);
      setWorldChange(null);
    });
  };

  if (loading) return <main className="loading-screen">正在打开你的旅行档案…</main>;

  return (
    <>
      {gate === "cover" && visualSkin === "archive" && (
        <SkinEditionControl skin={visualSkin} onOpen={() => setSkinEditionOpen(true)} />
      )}
      {skinEditionOpen && (
        <SkinEditionSheet
          skin={visualSkin}
          onClose={() => setSkinEditionOpen(false)}
          onSelect={chooseVisualSkin}
        />
      )}
      {guideOpen && (
        <GuideSheet
          visualSkin={visualSkin}
          archive={{
            ...archiveStatus,
            personalCount: memories.filter((memory) => !memory.isExample).length,
          }}
          onClose={() => directTransition("paper", () => setGuideOpen(false))}
          onReplayOnboarding={replayOnboarding}
          onSelectSkin={chooseVisualSkin}
          onExport={() => void exportArchive()}
          onImport={() => void importArchive()}
          onBindFolder={() => void bindArchiveFolder()}
        />
      )}
      {storageDirectoryOpen && (
        <StorageDirectorySheet
          archive={archiveStatus}
          receipts={storageReceipts}
          onClose={() => directTransition("paper", () => setStorageDirectoryOpen(false))}
          onRename={renameArchiveOwner}
          onRestore={restoreLatestRecovery}
        />
      )}
      {(gate === "cover" || gate === "wait" || coverFading) && (
        <CoverGate
          fading={gate !== "cover" || coverFading}
          onEnter={enterBook}
          rootRef={coverRef}
          visualSkin={visualSkin}
        />
      )}
      {(gate === "cover" || gate === "wait" || coverFading) && (
        <CoverWait
          lit={gate === "wait" || coverFading}
          ready={warmed}
          progress={waitProgress}
          onContinue={() => void continueToMap()}
          archive={archiveStatus}
          ownerDraft={ownerDraft}
          onOwnerDraft={setOwnerDraft}
          archivePathDraft={archivePathDraft}
          onChooseArchivePath={() => void chooseArchivePath()}
          onReconnectArchive={() => void reconnectArchive()}
          busy={archiveSetupBusy}
          error={archiveSetupError}
          visualSkin={visualSkin}
        />
      )}
      {gate === "onboarding" && onboardingStage === "places" && (
        <OnboardingPlaces
          memories={[]}
          rooms={rooms}
          selectedNames={visitedProvinceNames}
          visualSkin={visualSkin}
          onToggle={toggleVisitedProvince}
          onClear={() => setVisitedProvinceNames(new Set())}
          onContinue={() => void continueOnboardingPlaces()}
          onClose={
            onboardingReplay
              ? () => {
                  setOnboardingReplay(false);
                  setGate("map");
                }
              : undefined
          }
        />
      )}
      {gate === "onboarding" && onboardingStage === "entry" && (
        <main className="onboarding-entry-stage" aria-label="第一次填写引导">
          <div>
            <p className="eyebrow">第一次打开 · 02</p>
            <strong>先按自己的方式写完一页</strong>
            <span>先选省市，再记下画面和一句话；顶部的 AI 整理是完成基础记录后的可选路线。</span>
          </div>
          <MemoryEditor
            tutorial
            initialMemory={onboardingDraft}
            onClose={() => directTransition("paper", () => setOnboardingStage("places"))}
            onSave={saveMemory}
            onDelete={requestDelete}
          />
        </main>
      )}
      {(gate === "wait" || gate === "map") && (
        <main className={gate === "map" ? "app-shell app-shell--atlas" : "atlas-warm-shell"}>
          {gate === "map" ? (
            <SideRail
              active="map"
              ownerName={archiveStatus.ownerName}
              onMap={() => setGate("map")}
              onPages={turnFromMap}
              onIndex={openIndex}
              onStorage={() => void openStorageDirectory()}
              onWrite={() => openNewMemory()}
              onGuide={() => directTransition("paper", () => setGuideOpen(true))}
            />
          ) : (
            <span className="atlas-warm-slot" />
          )}
          <div className={gate === "map" ? "atlas-map-home" : "atlas-warm-map"}>
            <div className="edition-map-world" aria-hidden="true">
              <img src={EDITION_02_ATMOSPHERE} alt="" />
              <i />
            </div>
            {(preheat || gate === "map") && (
              <div className="atlas-map-canvas atlas-map-canvas--plate">
                <Suspense fallback={<div className="life-map" aria-hidden="true" />}>
                  <ClientLifeMap
                    memories={visibleMemories}
                    selectedMemory={null}
                    onSelectMemory={openMemoryFromMap}
                    onSelectProvince={(place) => stayOnCarousel(place.shortName)}
                    layoutKey={gate === "map" ? "map-home" : "map-warm"}
                    focus={gate === "map" ? mapFocus : null}
                    onFocusEnd={() => setMapFocus(null)}
                    visualSkin={visualSkin}
                    litProvinceNames={[...visitedProvinceNames]}
                  />
                </Suspense>
              </div>
            )}
            {gate === "map" && (
              <>
                <div className="atlas-map-brand" aria-hidden="true">
                  <strong>人生地图</strong>
                  <span>LIFE ATLAS · 人生目录</span>
                </div>
                <div className="atlas-map-intro">
                  <p>{archiveStatus.ownerName ? `${archiveStatus.ownerName}的人生地图` : "人生目录"}</p>
                  <span>地点只是入口，留下的是时间。</span>
                </div>
                <i className="archive-light archive-light--map" aria-hidden="true" />
                <p className="atlas-map-mark">中国</p>
                <p className="atlas-map-north" aria-hidden="true">
                  <span>▲</span>北
                </p>
                <p className="atlas-map-key">
                  <i className="is-warm" />
                  已点亮
                  <i />
                  待探索
                </p>
                <p className="atlas-map-verse">写下一个瞬间，地图就会随之点亮。</p>
                <button className="atlas-map-turn" type="button" onClick={turnFromMap}>
                  <span>翻开各省</span>
                  <CaretRight size={22} weight="light" />
                </button>
                <nav className="atlas-map-index" aria-label="省份目录">
                  {rooms.map((room, index) => (
                    <button
                      key={room.shortName}
                      className={writtenNames.has(room.shortName) ? "is-lit" : undefined}
                      type="button"
                      onClick={() => stayOnCarousel(room.shortName)}
                    >
                      <small>{String(index + 1).padStart(2, "0")}</small>
                      <span>{room.shortName}</span>
                    </button>
                  ))}
                </nav>
                {worldChange ? (
                  <WorldChange
                    memory={worldChange}
                    stats={lifeStats}
                    action={worldChangeAction}
                    onClose={() => directTransition("paper", () => setWorldChange(null))}
                    onOpen={() => openMemoryFromMap(worldChange.id)}
                    onContinue={() => continueWriting(worldChange)}
                  />
                ) : null}
              </>
            )}
          </div>
        </main>
      )}
      {gate === "open" && (
        <main
          className={openProvince ? "app-shell app-shell--province" : "app-shell app-shell--stage"}
        >
          {openProvince ? (
            <>
              <SideRail
                active="room"
                ownerName={archiveStatus.ownerName}
                onMap={backToMap}
                onPages={returnToCarousel}
                onIndex={openIndex}
                onStorage={() => void openStorageDirectory()}
                onWrite={writeInProvince}
                onGuide={() => directTransition("paper", () => setGuideOpen(true))}
              />
              <ProvinceRoom
                place={openProvince}
                memories={provinceMemories}
                archiveMemory={archiveMemory}
                onBackToMap={backToMap}
                onOpenMemory={openProvinceArchive}
                onCloseArchive={closeProvinceArchive}
                onWrite={writeInProvince}
                onEdit={openEditMemory}
                onRetrospect={openRetrospection}
                onDelete={archiveMemory ? () => requestDelete(archiveMemory.id) : undefined}
              />
            </>
          ) : (
            <section
              className={
                leaving
                  ? "map-stage map-stage--carousel is-leaving"
                  : "map-stage map-stage--carousel"
              }
            >
              <div className="atlas-world" aria-hidden="true">
                <img className={pane.show === "a" ? "is-on" : undefined} src={pane.a.src} alt="" />
                <img className={pane.show === "b" ? "is-on" : undefined} src={pane.b.src} alt="" />
                <div className="atlas-world__veil" />
              </div>
              <p className="cover-gate__logo atlas-menu">人生地图</p>
              <button className="atlas-map-btn" type="button" onClick={openMap}>
                <MapTrifold size={15} weight="light" />
                <span>地图</span>
                <CaretRight size={14} weight="light" />
              </button>
              <div className="atlas-hero">
                <p
                  className={
                    shownTone === "dusk" ? "atlas-kicker atlas-kicker--light" : "atlas-kicker"
                  }
                >
                  中国
                </p>
                <h1
                  className={[
                    "atlas-title",
                    shownTone === "dusk" ? "atlas-title--light" : "",
                    titleOn ? "is-on" : "",
                  ]
                    .filter(Boolean)
                    .join(" ")}
                >
                  {shownName}
                </h1>
                <button
                  className={
                    shownTone === "dusk" ? "atlas-enter atlas-enter--light" : "atlas-enter"
                  }
                  type="button"
                  onClick={() =>
                    goToProvince(provincePlace(currentRoom.shortName), currentMemory?.id)
                  }
                >
                  <span>走进去</span>
                  <CaretRight size={18} weight="light" />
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
              <button
                className="round-add atlas-add"
                type="button"
                onClick={() => openNewMemory()}
                aria-label="保存新的记忆"
              >
                <Plus size={20} weight="light" />
              </button>
            </section>
          )}
        </main>
      )}
      {editorOpen && (
        <MemoryEditor
          initialMemory={editorMemory}
          onClose={closeEditor}
          onSave={saveMemory}
          onDelete={requestDelete}
        />
      )}
      {retrospectMemory && (
        <RetrospectionEditor
          memory={retrospectMemory}
          onClose={closeRetrospection}
          onSave={saveRetrospection}
        />
      )}
      {indexOpen && (
        <ArchiveIndex
          memories={visibleMemories}
          onClose={closeIndex}
          onSelect={openMemoryFromIndex}
          onDelete={requestDelete}
          onExport={() => void exportArchive()}
        />
      )}
      {pendingDelete && (
        <DeleteAsk
          memory={pendingDelete}
          onKeep={closeDeleteAsk}
          onDrop={() => void deleteMemory(pendingDelete.id)}
        />
      )}
      {toast && (
        <div className="toast" role="status">
          {toast}
        </div>
      )}
      <TransitionDirector transition={transition} />
    </>
  );
}
