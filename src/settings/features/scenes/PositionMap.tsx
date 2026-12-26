// Hình taskbar thu nhỏ: chỗ của từng plugin, và khung kéo được cho plugin đang chọn.
import { useRef, type CSSProperties, type PointerEvent } from "react";
import type { Instance, Layout, Plugin } from "../../api/client";
import { t } from "../../i18n";
import { PluginIcon } from "../../ui/PluginIcon";
import { useTint } from "../../ui/tint";
import { STEP, type Edge, type Region } from "./layout";

const percent = (v: number) => `${Math.round(v * 100)}%`;
const span = (l: Layout): CSSProperties =>
  l.kind === "full"
    ? { left: 0, width: "100%" }
    : { left: percent(l.from), width: percent(l.to - l.from) };

function Mark({
  inst,
  plugin,
  name,
  layout,
  z,
  onSelect,
}: {
  inst: Instance;
  plugin: Plugin;
  name: string;
  layout: Layout;
  z: number;
  onSelect(): void;
}) {
  const tint = useTint(plugin.icon);
  return (
    <button
      type="button"
      className={`mark ${layout.kind}`}
      data-mark={inst.id}
      aria-label={t("map.select", undefined, { name })}
      onClick={onSelect}
      style={
        {
          ...span(layout),
          "--tint": tint,
          opacity: Math.max(0.25, inst.opacity),
          zIndex: z,
        } as CSSProperties
      }
    >
      <PluginIcon icon={plugin.icon} name={name} />
      <span>{name}</span>
    </button>
  );
}

function Frame({
  name,
  region,
  onShift,
}: {
  name: string;
  region: Region;
  /** Dời so với `start` (mặc định: chỗ đang có). */
  onShift(edge: Edge, by: number, start?: Region): void;
}) {
  const grab = useRef<{ x: number; width: number; edge: Edge; start: Region }>();
  const down = (e: PointerEvent<HTMLButtonElement>) => {
    if (e.button !== 0) return;
    const width = e.currentTarget.parentElement!.getBoundingClientRect().width;
    const edge = (e.target as HTMLElement).dataset.edge as Edge | undefined;
    e.currentTarget.setPointerCapture?.(e.pointerId);
    grab.current = { x: e.clientX, width, edge: edge ?? "both", start: region };
  };
  const move = (e: PointerEvent) => {
    const g = grab.current;
    if (g?.width) onShift(g.edge, (e.clientX - g.x) / g.width, g.start);
  };
  const end = () => {
    grab.current = undefined;
  };
  return (
    <button
      type="button"
      className="frame"
      data-frame
      aria-label={t("map.frame", undefined, {
        name,
        from: percent(region.from),
        to: percent(region.to),
      })}
      style={span(region)}
      onPointerDown={down}
      onPointerMove={move}
      onPointerUp={end}
      onPointerCancel={end}
      onKeyDown={(e) => {
        const by = { ArrowLeft: -STEP, ArrowRight: STEP }[e.key];
        if (!by) return;
        e.preventDefault();
        onShift(e.shiftKey ? "to" : "both", by);
      }}
    >
      <span className="edge from" data-edge="from" />
      <span className="edge to" data-edge="to" />
    </button>
  );
}

/** Taskbar giả ở đáy hình. */
export function FakeTaskbar() {
  return (
    <div className="fake-taskbar" aria-hidden="true">
      <i />
      <i />
      <i />
      <i />
      <time>21:30</time>
    </div>
  );
}

export function PositionMap({
  instances,
  pluginOf,
  names,
  selected,
  layout,
  onShift,
  onSelect,
}: {
  /** Những plugin cần hiện, lớp trên cùng ở cuối. */
  instances: Instance[];
  pluginOf(id: string): Plugin | undefined;
  names: Map<string, string>;
  /** Plugin đang chọn, khi nó còn trên máy. */
  selected: Instance | null;
  /** Chỗ đang kéo tới của plugin đang chọn; đi trước giá trị đã lưu. */
  layout: Layout | null;
  onShift(edge: Edge, by: number, start?: Region): void;
  onSelect(id: string): void;
}) {
  const canDrag = selected && layout?.kind === "region";
  return (
    <section className="map" aria-label={t("map.label")}>
      <p>{t(canDrag ? "map.dragHint" : "map.hint")}</p>
      <FakeTaskbar />
      {instances.map((inst, z) => {
        const plugin = pluginOf(inst.pluginId);
        return (
          plugin && (
            <Mark
              key={inst.id}
              inst={inst}
              plugin={plugin}
              name={names.get(inst.id) ?? ""}
              layout={inst.id === selected?.id && layout ? layout : inst.layout}
              z={z + 1}
              onSelect={() => onSelect(inst.id)}
            />
          )
        );
      })}
      {canDrag && (
        <Frame
          name={names.get(selected.id) ?? ""}
          region={layout}
          onShift={onShift}
        />
      )}
      {selected && layout?.kind === "full" && (
        <div className="frame full" aria-hidden="true" />
      )}
    </section>
  );
}
