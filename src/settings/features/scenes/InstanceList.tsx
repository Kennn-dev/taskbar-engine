// Danh sách instance của cảnh, lớp trên cùng ở đầu; kéo thả để đổi thứ tự lớp.
import {
  closestCenter,
  DndContext,
  KeyboardSensor,
  PointerSensor,
  useSensor,
  useSensors,
} from "@dnd-kit/core";
import {
  arrayMove,
  SortableContext,
  sortableKeyboardCoordinates,
  useSortable,
  verticalListSortingStrategy,
} from "@dnd-kit/sortable";
import type { Instance, Plugin } from "../../api/client";
import { pick, t, type Lang } from "../../i18n";

/**
 * Thứ tự lớp (dưới → trên) sau khi kéo `active` tới chỗ `over` trong danh sách hiện
 * ngược. `null` khi không có gì đổi.
 */
export function orderAfterDrag(
  ids: string[],
  active: string,
  over: string,
): string[] | null {
  const from = ids.indexOf(active);
  const to = ids.indexOf(over);
  if (from < 0 || to < 0 || from === to) return null;
  return arrayMove(ids, from, to);
}

export interface RowActions {
  onToggle(inst: Instance, enabled: boolean): void;
  onEdit(inst: Instance): void;
  onExport(inst: Instance, plugin: Plugin): void;
  onRetry(inst: Instance): void;
  onRemove(inst: Instance): void;
}

function Row({
  inst,
  plugin: p,
  lang,
  on,
}: {
  inst: Instance;
  plugin: Plugin | undefined;
  lang: Lang;
  on: RowActions;
}) {
  const s = useSortable({ id: inst.id });
  const style = s.transform
    ? {
        transform: `translate3d(${s.transform.x}px, ${s.transform.y}px, 0)`,
        transition: s.transition,
      }
    : undefined;
  return (
    <li
      ref={s.setNodeRef}
      style={style}
      data-instance={inst.id}
      data-status={inst.status}
    >
      <button
        type="button"
        data-drag
        aria-label={t("scenes.drag", lang)}
        style={{ touchAction: "none", cursor: "grab" }}
        {...s.attributes}
        {...s.listeners}
      >
        ⠿
      </button>
      <label>
        <input
          type="checkbox"
          checked={inst.enabled}
          onChange={(e) => on.onToggle(inst, e.target.checked)}
        />
        <span>{p ? pick(p.name, lang, p.id) : inst.pluginId}</span>
      </label>
      {inst.status === "missing" && (
        <small>{t("scenes.missing", lang)}</small>
      )}
      {inst.status === "failed" && (
        <>
          <small>{t("scenes.failed", lang)}</small>
          <button type="button" data-retry onClick={() => on.onRetry(inst)}>
            {t("scenes.retry", lang)}
          </button>
        </>
      )}
      {p && (
        <>
          <button type="button" data-edit onClick={() => on.onEdit(inst)}>
            {t("scenes.edit", lang)}
          </button>
          <button type="button" data-export onClick={() => on.onExport(inst, p)}>
            {t("scenes.export", lang)}
          </button>
        </>
      )}
      <button type="button" data-remove onClick={() => on.onRemove(inst)}>
        {t("scenes.remove", lang)}
      </button>
    </li>
  );
}

export function InstanceList({
  instances,
  pluginOf,
  lang,
  onReorder,
  ...on
}: {
  /** Thứ tự lớp: phần tử cuối nằm trên cùng. */
  instances: Instance[];
  pluginOf(id: string): Plugin | undefined;
  lang: Lang;
  onReorder(ids: string[]): void;
} & RowActions) {
  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 4 } }),
    useSensor(KeyboardSensor, {
      coordinateGetter: sortableKeyboardCoordinates,
    }),
  );
  const shown = [...instances].reverse();
  return (
    <DndContext
      sensors={sensors}
      collisionDetection={closestCenter}
      onDragEnd={({ active, over }) => {
        const next =
          over &&
          orderAfterDrag(
            instances.map((i) => i.id),
            String(active.id),
            String(over.id),
          );
        if (next) onReorder(next);
      }}
    >
      <SortableContext
        items={shown.map((i) => i.id)}
        strategy={verticalListSortingStrategy}
      >
        <ul className="instances">
          {shown.map((inst) => (
            <Row
              key={inst.id}
              inst={inst}
              plugin={pluginOf(inst.pluginId)}
              lang={lang}
              on={on}
            />
          ))}
        </ul>
      </SortableContext>
    </DndContext>
  );
}
