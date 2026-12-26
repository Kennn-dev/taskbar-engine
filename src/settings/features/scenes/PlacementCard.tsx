// Thẻ "Vị trí": cả thanh hay một đoạn, độ rõ, và có nhận click không.
import type { Instance, Layout, Plugin } from "../../api/client";
import { NumberBox } from "../../form/NumberBox";
import { Slider } from "../../form/Slider";
import { t } from "../../i18n";
import { Switch } from "../../ui/Switch";
import type { Region } from "./layout";

const percent = (v: number) => `${Math.round(v * 100)}%`;
const whole = (v: number) => Math.round(v * 100);

export function PlacementCard({
  instance,
  plugin,
  layout,
  clicksOn,
  onKind,
  onRegion,
  onOpacity,
  onInteractive,
  onOpenClicks,
}: {
  instance: Instance;
  plugin: Plugin;
  layout: Layout;
  /** Click đang được bật chung cho mọi plugin. */
  clicksOn: boolean;
  onKind(kind: Layout["kind"]): void;
  onRegion(change: Partial<Pick<Region, "from" | "to">>): void;
  onOpacity(v: number): Promise<unknown>;
  onInteractive(on: boolean): void;
  /** Mở chỗ bật click chung. */
  onOpenClicks(): void;
}) {
  const kinds = (["full", "region"] as const).filter((k) =>
    plugin.layouts.includes(k),
  );
  return (
    <section className="card">
      <h2>{t("place.title")}</h2>
      {kinds.length > 1 ? (
        <div className="segments" role="group" aria-label={t("place.title")}>
          {kinds.map((kind) => (
            <button
              key={kind}
              type="button"
              data-layout={kind}
              aria-pressed={layout.kind === kind}
              onClick={() => onKind(kind)}
            >
              {t(`place.${kind}`)}
            </button>
          ))}
        </div>
      ) : (
        layout.kind === "full" && <p className="muted">{t("place.fullOnly")}</p>
      )}
      {layout.kind === "region" && (
        <div className="span">
          <label>
            {t("place.from")}
            <NumberBox
              data-from
              min={0}
              max={whole(layout.to) - 1}
              step={1}
              value={whole(layout.from)}
              onChange={(v) => onRegion({ from: v / 100 })}
            />
          </label>
          <label>
            {t("place.to")}
            <NumberBox
              data-to
              min={whole(layout.from) + 1}
              max={100}
              step={1}
              value={whole(layout.to)}
              onChange={(v) => onRegion({ to: v / 100 })}
            />
          </label>
          %
        </div>
      )}
      <label className="opacity">
        {t("place.opacity")}
        <Slider
          data-opacity
          min={0}
          max={1}
          step={0.05}
          value={instance.opacity}
          format={percent}
          onChange={onOpacity}
        />
      </label>
      {plugin.interactive && (
        <div>
          <label className="between">
            {t("place.interactive")}
            <Switch
              data-interactive
              checked={instance.interactive && clicksOn}
              disabled={!clicksOn}
              onChange={onInteractive}
            />
          </label>
          {!clicksOn && (
            <p className="muted small">
              {t("place.clicksOff")}{" "}
              <button
                type="button"
                className="link"
                data-open-clicks
                onClick={onOpenClicks}
              >
                {t("place.openSettings")}
              </button>
            </p>
          )}
        </div>
      )}
    </section>
  );
}
