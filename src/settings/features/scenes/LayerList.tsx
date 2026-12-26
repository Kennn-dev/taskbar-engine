// Các plugin trong cảnh, lớp trên cùng ở đầu. Kéo, hoặc bấm mũi tên, để đổi thứ tự lớp.
import {
  closestCenter,
  DndContext,
  PointerSensor,
  useSensor,
  useSensors,
} from "@dnd-kit/core";
import {
  SortableContext,
  useSortable,
  verticalListSortingStrategy,
} from "@dnd-kit/sortable";
import { useState } from "react";
import type { Instance, Plugin } from "../../api/client";
import { t } from "../../i18n";
import { GripIcon } from "../../ui/icons";
import { PluginIcon } from "../../ui/PluginIcon";
import { Switch } from "../../ui/Switch";
import { orderAfterMove, stateOf, type LayerState } from "./instances";

function Row({
  inst,
  plugin,
  name,
  state,
  place,
  selected,
  onStep,
  onSelect,
  onToggle,
}: {
  inst: Instance;
  plugin: Plugin | undefined;
  name: string;
  state: LayerState;
  /** Ví dụ "2 trên 3", đếm từ lớp trên cùng. */
  place: { at: string; of: string };
  selected: boolean;
  onStep(step: -1 | 1): void;
  onSelect(): void;
  onToggle(on: boolean): void;
}) {
  const s = useSortable({ id: inst.id });
  return (
    <li
      ref={s.setNodeRef}
      className={`layer ${state}${selected ? " selected" : ""}`}
      style={
        s.transform
          ? {
              transform: `translate3d(0, ${s.transform.y}px, 0)`,
              transition: s.transition,
            }
          : undefined
      }
      data-instance={inst.id}
      data-state={state}
    >
      <button
        type="button"
        className="grip"
        data-drag
        aria-label={t("layer.move", undefined, { name, ...place })}
        title={t("layer.moveHint")}
        {...s.listeners}
        onKeyDown={(e) => {
          const step = { ArrowUp: -1, ArrowDown: 1 }[e.key] as -1 | 1 | undefined;
          if (!step) return;
          e.preventDefault();
          onStep(step);
        }}
      >
        <GripIcon />
      </button>
      <button
        type="button"
        className="layer-main"
        data-select
        aria-current={selected ? "true" : undefined}
        onClick={onSelect}
      >
        <span className="layer-icon">
          <PluginIcon icon={plugin?.icon} name={plugin ? name : "?"} />
          <span className={`dot ${state}`} />
        </span>
        <span className="layer-text">
          <strong>{name}</strong>
          <small>{t(`state.${state}`)}</small>
        </span>
      </button>
      <Switch
        aria-label={t("layer.switch", undefined, { name })}
        checked={inst.enabled && state !== "missing"}
        disabled={state === "missing"}
        onChange={onToggle}
      />
    </li>
  );
}

export function LayerList({
  instances,
  pluginOf,
  names,
  masterOn,
  selected,
  onOrder,
  onSelect,
  onToggle,
}: {
  /** Thứ tự lớp: phần tử cuối nằm trên cùng. */
  instances: Instance[];
  pluginOf(id: string): Plugin | undefined;
  names: Map<string, string>;
  masterOn: boolean;
  selected: string | null;
  onOrder(ids: string[]): void;
  onSelect(id: string): void;
  onToggle(id: string, on: boolean): void;
}) {
  const [said, setSaid] = useState("");
  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 4 } }),
  );
  const shown = [...instances].reverse();
  const total = String(shown.length);

  const move = (id: string, over: string) => {
    const next = orderAfterMove(
      instances.map((i) => i.id),
      id,
      over,
    );
    if (!next) return;
    onOrder(next);
    setSaid(
      t("layer.moved", undefined, {
        name: names.get(id) ?? "",
        at: String(next.length - next.indexOf(id)),
        of: total,
      }),
    );
  };

  return (
    <DndContext
      sensors={sensors}
      collisionDetection={closestCenter}
      // Có câu đọc riêng ở dưới; câu mặc định của dnd-kit là tiếng Anh.
      accessibility={{
        announcements: {
          onDragStart: () => undefined,
          onDragOver: () => undefined,
          onDragEnd: () => undefined,
          onDragCancel: () => undefined,
        },
        screenReaderInstructions: { draggable: "" },
      }}
      onDragEnd={({ active, over }) => {
        if (over) move(String(active.id), String(over.id));
      }}
    >
      <SortableContext
        items={shown.map((i) => i.id)}
        strategy={verticalListSortingStrategy}
      >
        <ul className="layers">
          {shown.map((inst, at) => (
            <Row
              key={inst.id}
              inst={inst}
              plugin={pluginOf(inst.pluginId)}
              name={names.get(inst.id) ?? inst.pluginId}
              state={stateOf(inst, masterOn)}
              place={{ at: String(at + 1), of: total }}
              selected={inst.id === selected}
              onStep={(step) => {
                const over = shown[at + step];
                if (over) move(inst.id, over.id);
              }}
              onSelect={() => onSelect(inst.id)}
              onToggle={(on) => onToggle(inst.id, on)}
            />
          ))}
        </ul>
      </SortableContext>
      <p className="sr-only" aria-live="polite" data-said>
        {said}
      </p>
    </DndContext>
  );
}
