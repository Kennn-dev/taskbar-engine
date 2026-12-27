// Phần chính của một cảnh khi có plugin đang chọn: hình vị trí, chỗ đặt, tùy chỉnh.
import { useRef } from "react";
import type { Instance, Layout, Plugin, SceneBook } from "../../api/client";
import { isChanged, SettingsForm } from "../../form/SettingsForm";
import { useLatest } from "../../form/useLatest";
import { getLang, t } from "../../i18n";
import { PluginIcon } from "../../ui/PluginIcon";
import { stateOf, takesImages } from "./instances";
import { shift } from "./layout";
import { PlacementCard } from "./PlacementCard";
import { PositionMap } from "./PositionMap";

export interface InstanceActions {
  onSelect(id: string): void;
  onInfo(plugin: Plugin): void;
  onShare(inst: Instance, plugin: Plugin): void;
  onRemove(inst: Instance): void;
  onRetry(inst: Instance): void;
  onReset(inst: Instance): void;
  onInstall(): void;
  onOpenClicks(): void;
  /** Các hàm dưới đây xong khi `instance` đã là bản mới lưu. */
  onLayout(inst: Instance, layout: Layout): Promise<unknown>;
  onOpacity(inst: Instance, v: number): Promise<unknown>;
  onInteractive(inst: Instance, on: boolean): void;
  onSound(inst: Instance, on: boolean): void;
  onValue(inst: Instance, key: string, value: unknown): Promise<unknown>;
  onPickImage(inst: Instance, key: string): void;
  /** Chọn nhiều ảnh, mỗi ảnh thành một bản riêng của plugin này. */
  onAddImages(inst: Instance): void;
}

const DEFAULT_REGION = { from: 0, to: 0.25 };

/** Dựng lại (`key`) cho mỗi instance: bản nháp chỗ đặt là của riêng nó. */
export function InstancePane({
  inst,
  plugin,
  book,
  instances,
  pluginOf,
  names,
  fonts,
  on,
}: {
  inst: Instance;
  /** Không có khi plugin đã bị gỡ khỏi máy. */
  plugin: Plugin | undefined;
  book: SceneBook;
  instances: Instance[];
  pluginOf(id: string): Plugin | undefined;
  names: Map<string, string>;
  fonts: string[];
  on: InstanceActions;
}) {
  // Khung kéo, ô số và nút "Một đoạn" dùng chung một bản nháp, nên không ghi đè nhau.
  const [layout, change] = useLatest(inst.layout, (l) => on.onLayout(inst, l));
  // Đoạn đã chỉnh, để đổi sang "Cả thanh" rồi quay lại không mất.
  const region = useRef(plugin?.defaultRegion ?? DEFAULT_REGION);
  if (layout.kind === "region") {
    region.current = { from: layout.from, to: layout.to };
  }

  const masterOn = book.global.enabled;
  const name = names.get(inst.id) ?? inst.pluginId;
  const shown = instances.filter(
    (i) => i.id === inst.id || stateOf(i, masterOn) === "running",
  );

  return (
    <main className="pane" data-editor={inst.id}>
      <header className="bar">
        {plugin && <PluginIcon icon={plugin.icon} name={name} />}
        <h1>{name}</h1>
        {plugin && (
          <button
            type="button"
            className="link"
            data-info
            onClick={() => on.onInfo(plugin)}
          >
            {t("plugin.info")}
          </button>
        )}
        <span className="grow" />
        {plugin && (
          <button
            type="button"
            className="btn"
            data-export
            onClick={() => on.onShare(inst, plugin)}
          >
            {t("plugin.shareSetup")}
          </button>
        )}
        <button
          type="button"
          className="btn red"
          data-remove
          onClick={() => on.onRemove(inst)}
        >
          {t("plugin.takeOut")}
        </button>
      </header>
      <div className="map-area">
        <PositionMap
          instances={shown}
          pluginOf={pluginOf}
          names={names}
          selected={plugin ? inst : null}
          layout={layout}
          onSelect={on.onSelect}
          onShift={(edge, by, start) =>
            change((l) =>
              l.kind === "region" ? shift(start ?? l, edge, by) : l,
            )
          }
        />
      </div>
      <div className="scroll">
        {!plugin && (
          <section className="panel warn" data-missing>
            <h2>{t("missing.title")}</h2>
            <p>{t("missing.text")}</p>
            <button
              type="button"
              className="btn white"
              data-install
              onClick={on.onInstall}
            >
              {t("library.install")}
            </button>
          </section>
        )}
        {plugin && inst.enabled && inst.status === "failed" && (
          <section className="panel error" data-failed>
            <div>
              <h2>{t("failed.title", undefined, { name })}</h2>
              <p>{t("failed.text")}</p>
            </div>
            <button
              type="button"
              className="btn white"
              data-retry
              onClick={() => on.onRetry(inst)}
            >
              {t("failed.retry")}
            </button>
          </section>
        )}
        {plugin && (
          <div className="cards">
            <PlacementCard
              instance={inst}
              plugin={plugin}
              layout={layout}
              clicksOn={book.global.allowClicks}
              soundOn={book.global.allowSound}
              onKind={(kind) =>
                change(({ heightRatio }) =>
                  kind === "region"
                    ? { kind, ...region.current, heightRatio }
                    : { kind, heightRatio },
                )
              }
              onRegion={(r) =>
                change((l) => {
                  if (l.kind !== "region") return l;
                  const next = { ...l, ...r };
                  return next.from < next.to ? next : l;
                })
              }
              onOpacity={(v) => on.onOpacity(inst, v)}
              onInteractive={(v) => on.onInteractive(inst, v)}
              onSound={(v) => on.onSound(inst, v)}
              onOpenClicks={on.onOpenClicks}
            />
            <section className="card">
              <div className="between">
                <h2>{t("form.title")}</h2>
                {isChanged(plugin.settings, inst.values) && (
                  <button
                    type="button"
                    className="link"
                    data-reset
                    onClick={() => on.onReset(inst)}
                  >
                    {t("form.reset")}
                  </button>
                )}
              </div>
              {takesImages(plugin) && (
                <div className="many-images">
                  <button
                    type="button"
                    className="btn primary"
                    data-add-images
                    onClick={() => on.onAddImages(inst)}
                  >
                    {t("images.add")}
                  </button>
                  <small className="muted">{t("images.hint")}</small>
                </div>
              )}
              {plugin.settings.length === 0 ? (
                <p className="muted">{t("form.nothing")}</p>
              ) : (
                <SettingsForm
                  defs={plugin.settings}
                  values={inst.values}
                  lang={getLang()}
                  fonts={fonts}
                  onChange={(key, value) => on.onValue(inst, key, value)}
                  onPickImage={(key) => on.onPickImage(inst, key)}
                />
              )}
            </section>
          </div>
        )}
      </div>
    </main>
  );
}
