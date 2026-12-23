// Chỗ đặt, độ mờ và quyền nhận click của một instance.
import type { Instance, Layout, Plugin } from "../../api/client";
import { Slider } from "../../form/Slider";
import { t, type Lang } from "../../i18n";

/** Vùng hẹp nhất, cũng là bước của thanh trượt. */
const STEP = 0.01;
const round = (v: number) => Math.round(v * 100) / 100;
const percent = (v: number) => `${Math.round(v * 100)}%`;

export function PlacementFields({
  instance: inst,
  plugin,
  lang,
  onLayout,
  onOpacity,
  onInteractive,
}: {
  instance: Instance;
  plugin: Plugin;
  lang: Lang;
  onLayout(l: Layout): void;
  onOpacity(v: number): void;
  onInteractive(v: boolean): void;
}) {
  const l = inst.layout;
  const { heightRatio } = l;
  const pickKind = (kind: string) =>
    onLayout(
      kind === "region"
        ? { kind: "region", from: 0, to: 0.25, heightRatio }
        : { kind: "full", heightRatio },
    );
  return (
    <fieldset className="placement">
      <legend>{t("place.title", lang)}</legend>
      {plugin.layouts.map((kind) => (
        <label key={kind}>
          <input
            type="radio"
            name={`layout-${inst.id}`}
            data-layout={kind}
            checked={l.kind === kind}
            onChange={() => pickKind(kind)}
          />
          {t(`place.${kind}`, lang)}
        </label>
      ))}
      {l.kind === "region" && (
        <>
          <label>
            {t("place.from", lang)}
            <Slider
              data-from
              min={0}
              max={1}
              step={STEP}
              value={l.from}
              format={percent}
              onChange={(v) =>
                onLayout({
                  ...l,
                  from: Math.max(0, round(Math.min(v, l.to - STEP))),
                })
              }
            />
          </label>
          <label>
            {t("place.to", lang)}
            <Slider
              data-to
              min={0}
              max={1}
              step={STEP}
              value={l.to}
              format={percent}
              onChange={(v) =>
                onLayout({
                  ...l,
                  to: Math.min(1, round(Math.max(v, l.from + STEP))),
                })
              }
            />
          </label>
        </>
      )}
      <label>
        {t("place.opacity", lang)}
        <Slider
          data-opacity
          min={0}
          max={1}
          step={0.05}
          value={inst.opacity}
          format={percent}
          onChange={onOpacity}
        />
      </label>
      {plugin.interactive && (
        <label>
          <input
            type="checkbox"
            data-interactive
            checked={inst.interactive}
            onChange={(e) => onInteractive(e.target.checked)}
          />
          {t("place.interactive", lang)}
        </label>
      )}
    </fieldset>
  );
}
