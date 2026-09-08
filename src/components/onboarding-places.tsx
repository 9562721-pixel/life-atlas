import { Check, MapTrifold } from "@phosphor-icons/react";
import type { Memory } from "@/data/types";
import type { ProvinceRoomSpec } from "@/data/province-rooms";
import { ClientLifeMap } from "./client-life-map";
import type { VisualSkin } from "./visual-skin";

export function OnboardingPlaces({
  memories,
  rooms,
  selectedNames,
  visualSkin,
  onToggle,
  onClear,
  onContinue,
  onSkipToMap,
  onClose,
}: {
  memories: Memory[];
  rooms: ProvinceRoomSpec[];
  selectedNames: Set<string>;
  visualSkin: VisualSkin;
  onToggle: (shortName: string) => void;
  onClear: () => void;
  onContinue: () => void;
  onSkipToMap?: () => void;
  onClose?: () => void;
}) {
  return (
    <main className="onboarding-places">
      <section className="onboarding-places__copy">
        <p className="eyebrow">第一步 · 足迹</p>
        <h1>先点亮你去过的地方</h1>
        <p>
          这里只记下足迹，不会编造回忆。点亮之后可以先看地图，也可以马上写下第一页。
        </p>
        <div className="onboarding-places__legend" aria-hidden="true">
          <span><i className="is-print" />足迹</span>
          <span><i className="is-written" />记录</span>
        </div>
        <div className="onboarding-places__count" aria-live="polite">
          <MapTrifold size={20} weight="light" />
          <strong>{selectedNames.size}</strong>
          <span>个地方已点亮</span>
        </div>
        <div className="onboarding-places__actions">
          <button className="secondary-button" type="button" onClick={onClear}>
            清空重选
          </button>
          {onClose ? (
            <button className="secondary-button" type="button" onClick={onClose}>
              暂不修改
            </button>
          ) : null}
          {onSkipToMap ? (
            <button className="secondary-button" type="button" onClick={onSkipToMap}>
              先去看地图
            </button>
          ) : null}
          <button className="primary-action" type="button" onClick={onContinue}>
            写下第一页
          </button>
        </div>
      </section>
      <section className="onboarding-places__map" aria-label="选择去过的省份">
        <ClientLifeMap
          memories={memories}
          selectedMemory={null}
          onSelectMemory={() => undefined}
          onSelectProvince={(place) => onToggle(place.shortName)}
          layoutKey="onboarding-places"
          visualSkin={visualSkin}
          litProvinceNames={[...selectedNames]}
        />
      </section>
      <nav className="onboarding-places__list" aria-label="省份名单">
        {rooms.map((room) => {
          const selected = selectedNames.has(room.shortName);
          return (
            <button
              key={room.shortName}
              className={selected ? "is-selected" : undefined}
              type="button"
              aria-pressed={selected}
              onClick={() => onToggle(room.shortName)}
            >
              <span>{room.shortName}</span>
              {selected ? <Check size={13} weight="bold" /> : null}
            </button>
          );
        })}
      </nav>
    </main>
  );
}
