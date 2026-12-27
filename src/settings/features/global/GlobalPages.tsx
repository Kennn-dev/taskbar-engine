// Mục "Chung" và "Trên taskbar": mỗi lần đổi chỉ gửi đúng mục đó.
import type { ReactNode } from "react";
import type { GlobalPatch, GlobalSettings } from "../../api/client";
import { Slider } from "../../form/Slider";
import { t } from "../../i18n";
import { Switch } from "../../ui/Switch";
import { FakeTaskbar } from "../scenes/PositionMap";

const OVERFLOW = ["auto", "always", "never"] as const;

interface PageProps {
  settings: GlobalSettings;
  /** Resolve khi `settings` đã là bản mới lưu. */
  onUpdate(patch: GlobalPatch): Promise<unknown>;
}

function Row({
  name,
  children,
}: {
  /** Khóa i18n: `<name>` là tên, `<name>.hint` là câu giải thích. */
  name: string;
  children: ReactNode;
}) {
  return (
    <label className="row">
      <span>
        <strong>{t(name)}</strong>
        <small>{t(`${name}.hint`)}</small>
      </span>
      {children}
    </label>
  );
}

export function GeneralPage({ settings: g, onUpdate }: PageProps) {
  return (
    <div data-global>
      <Row name="global.autostart">
        <Switch
          data-autostart
          checked={g.autostart}
          onChange={(autostart) => void onUpdate({ autostart })}
        />
      </Row>
      <Row name="global.pauseOnBattery">
        <Switch
          data-pause-battery
          checked={g.pauseOnBattery}
          onChange={(pauseOnBattery) => void onUpdate({ pauseOnBattery })}
        />
      </Row>
      <Row name="global.language">
        <select
          className="input"
          data-language
          value={g.language}
          onChange={(e) =>
            void onUpdate({ language: e.target.value === "en" ? "en" : "vi" })
          }
        >
          <option value="vi">Tiếng Việt</option>
          <option value="en">English</option>
        </select>
      </Row>
    </div>
  );
}

const BAR_PX = 60;

export function TaskbarPage({ settings: g, onUpdate }: PageProps) {
  const ratio = g.overflowMode === "never" ? 1 : g.overflowMaxRatio;
  return (
    <div data-global>
      <div className="overflow-map" aria-hidden="true">
        <div className="overflow-area" style={{ height: ratio * BAR_PX }} />
        <p>{t("global.drawnTo")}</p>
        <FakeTaskbar />
      </div>
      <Row name="global.allowClicks">
        <Switch
          data-allow-clicks
          checked={g.allowClicks}
          onChange={(allowClicks) => void onUpdate({ allowClicks })}
        />
      </Row>
      <Row name="global.allowSound">
        <Switch
          data-allow-sound
          checked={g.allowSound}
          onChange={(allowSound) => void onUpdate({ allowSound })}
        />
      </Row>
      <Row name="global.overflow">
        <select
          className="input"
          data-overflow
          value={g.overflowMode}
          onChange={(e) => {
            const m = OVERFLOW.find((x) => x === e.target.value);
            if (m) void onUpdate({ overflowMode: m });
          }}
        >
          {OVERFLOW.map((m) => (
            <option key={m} value={m}>
              {t(`global.overflow.${m}`)}
            </option>
          ))}
        </select>
      </Row>
      <Row name="global.ratio">
        <Slider
          data-ratio
          min={1}
          max={3}
          step={0.1}
          disabled={g.overflowMode === "never"}
          value={g.overflowMaxRatio}
          format={(v) => `×${v.toFixed(1)}`}
          onChange={(v) => onUpdate({ overflowMaxRatio: v })}
        />
      </Row>
    </div>
  );
}
