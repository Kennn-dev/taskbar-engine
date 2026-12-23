// Tab Cài đặt chung: mỗi lần đổi chỉ gửi đúng mục đó.
import { useCallback, useEffect, useState } from "react";
import {
  toUiError,
  type GlobalApi,
  type GlobalPatch,
  type GlobalSettings,
} from "../../api/client";
import { Slider } from "../../form/Slider";
import { setLang, t } from "../../i18n";

const OVERFLOW = ["auto", "always", "never"] as const;

export function GlobalTab({ api }: { api: GlobalApi }) {
  const [g, setG] = useState<GlobalSettings | null>(null);
  const [error, setError] = useState<string | null>(null);

  const reload = useCallback(async () => {
    try {
      const next = await api.getGlobal();
      setLang(next.language);
      setG(next);
    } catch (e) {
      setError(toUiError(e).message);
    }
  }, [api]);

  useEffect(() => {
    void reload();
    return api.onChanged(() => void reload());
  }, [api, reload]);

  const update = async (patch: GlobalPatch) => {
    try {
      await api.updateGlobal(patch);
      setError(null);
    } catch (e) {
      setError(toUiError(e).message);
    }
    await reload();
  };

  if (!g) return error ? <p role="alert">{error}</p> : <p>{t("loading")}</p>;
  const lang = g.language;
  return (
    <div className="global-tab" data-global>
      <h2>{t("tab.global", lang)}</h2>
      {error && (
        <p role="alert" onClick={() => setError(null)}>
          {error}
        </p>
      )}
      <label>
        <input
          type="checkbox"
          data-allow-clicks
          checked={g.allowClicks}
          onChange={(e) => void update({ allowClicks: e.target.checked })}
        />
        {t("global.allowClicks", lang)}
      </label>
      <label>
        {t("global.overflow", lang)}
        <select
          data-overflow
          value={g.overflowMode}
          onChange={(e) => {
            const m = OVERFLOW.find((x) => x === e.target.value);
            if (m) void update({ overflowMode: m });
          }}
        >
          {OVERFLOW.map((m) => (
            <option key={m} value={m}>
              {t(`global.overflow.${m}`, lang)}
            </option>
          ))}
        </select>
      </label>
      <label>
        {t("global.ratio", lang)}
        <Slider
          data-ratio
          min={1}
          max={3}
          step={0.1}
          value={g.overflowMaxRatio}
          format={(v) => `×${v.toFixed(1)}`}
          onChange={(v) => void update({ overflowMaxRatio: v })}
        />
      </label>
      <label>
        <input
          type="checkbox"
          data-pause-battery
          checked={g.pauseOnBattery}
          onChange={(e) => void update({ pauseOnBattery: e.target.checked })}
        />
        {t("global.pauseOnBattery", lang)}
      </label>
      <label>
        <input
          type="checkbox"
          data-autostart
          checked={g.autostart}
          onChange={(e) => void update({ autostart: e.target.checked })}
        />
        {t("global.autostart", lang)}
      </label>
      <label>
        {t("global.language", lang)}
        <select
          data-language
          value={g.language}
          onChange={(e) =>
            void update({ language: e.target.value === "en" ? "en" : "vi" })
          }
        >
          <option value="vi">Tiếng Việt</option>
          <option value="en">English</option>
        </select>
      </label>
    </div>
  );
}
