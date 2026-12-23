// Chỗ đặt, độ mờ và quyền nhận click của một instance.
import { useRef } from "react";
import type { Instance, Layout, Plugin } from "../../api/client";
import { Slider, SliderView } from "../../form/Slider";
import { useLatest } from "../../form/useLatest";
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
  onLayout(l: Layout): Promise<unknown> | void;
  onOpacity(v: number): Promise<unknown> | void;
  onInteractive(v: boolean): void;
}) {
  // Một bản nháp chung: kéo "Từ" rồi "Đến" liền nhau thì lần sau dựng từ lần trước.
  const [l, change] = useLatest(inst.layout, onLayout);
  // Đoạn đã chỉnh, để đổi sang "Cả thanh" rồi quay lại không mất.
  const region = useRef(plugin.defaultRegion ?? { from: 0, to: 0.25 });
  if (l.kind === "region") region.current = { from: l.from, to: l.to };

  const pickKind = (kind: string) =>
    change(({ heightRatio }) =>
      kind === "region"
        ? { kind: "region", ...region.current, heightRatio }
        : { kind: "full", heightRatio },
    );
  const setFrom = (v: number) =>
    change((c) =>
      c.kind === "region"
        ? { ...c, from: Math.max(0, round(Math.min(v, c.to - STEP))) }
        : c,
    );
  const setTo = (v: number) =>
    change((c) =>
      c.kind === "region"
        ? { ...c, to: Math.min(1, round(Math.max(v, c.from + STEP))) }
        : c,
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
            <SliderView
              data-from
              min={0}
              max={1}
              step={STEP}
              value={l.from}
              format={percent}
              onChange={setFrom}
            />
          </label>
          <label>
            {t("place.to", lang)}
            <SliderView
              data-to
              min={0}
              max={1}
              step={STEP}
              value={l.to}
              format={percent}
              onChange={setTo}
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
