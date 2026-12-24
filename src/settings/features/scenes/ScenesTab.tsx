// Tab Cảnh: chọn cảnh, danh sách instance của cảnh đang chạy, sửa từng instance.
import { useEffect, useState } from "react";
import type { Instance, ScenesApi } from "../../api/client";
import { pick, t, type Lang } from "../../i18n";
import { InstanceEditor } from "./InstanceEditor";
import { InstanceList } from "./InstanceList";
import { ScenePicker } from "./ScenePicker";
import { useScenes } from "./useScenes";

/** Xếp lại theo `order` đang chờ Rust xác nhận; tập instance đã khác thì bỏ qua. */
function inOrder(list: Instance[], order: string[] | null): Instance[] {
  if (!order || order.length !== list.length) return list;
  const next = order.map((id) => list.find((i) => i.id === id));
  return next.every((i) => i !== undefined) ? next : list;
}

export function ScenesTab({
  api,
  visible = true,
}: {
  api: ScenesApi;
  /** Tab đang được mở: chỉ lúc đó overlay mới vẽ viền instance đang sửa. */
  visible?: boolean;
}) {
  const s = useScenes(api);
  const [toAdd, setToAdd] = useState("");
  const [editing, setEditing] = useState<string | null>(null);
  const [pending, setPending] = useState<string[] | null>(null);

  const pluginOf = (id: string) => s.plugins.find((p) => p.id === id);
  const instances = inOrder(s.book?.instances ?? [], pending);
  const editingInst = instances.find((i) => i.id === editing);
  const editingPlugin = editingInst && pluginOf(editingInst.pluginId);
  const highlighted = (visible && editingPlugin && editingInst?.id) || null;

  useEffect(() => {
    if (!highlighted) return;
    // Viền chỉ để dễ nhìn: không vẽ được thì việc sửa vẫn chạy.
    api.highlightInstance(highlighted).catch(() => {});
    return () => void api.highlightInstance(null).catch(() => {});
  }, [api, highlighted]);

  if (!s.book) {
    return (
      <>
        {s.error && <p role="alert">{s.error}</p>}
        <p>{t("loading")}</p>
      </>
    );
  }

  const lang: Lang = s.book.language === "en" ? "en" : "vi";

  return (
    <div className="scenes-tab">
      <h2>{s.book.activeSceneName}</h2>
      <ScenePicker book={s.book} api={api} lang={lang} run={s.run} />
      {s.error && (
        <p role="alert" onClick={s.clearError}>
          {s.error}
        </p>
      )}

      {s.book.tooMany && (
        <p data-too-many role="status">
          {t("scenes.tooMany", lang)}
        </p>
      )}
      {instances.length === 0 ? (
        <p>{t("scenes.empty", lang)}</p>
      ) : (
        <small>{t("scenes.startHint", lang)}</small>
      )}
      <InstanceList
        instances={instances}
        pluginOf={pluginOf}
        lang={lang}
        onReorder={(ids) => {
          setPending(ids);
          void s
            .run(() => api.reorderInstances(ids))
            // Đã kéo tiếp thì thứ tự mới hơn vẫn đang chờ, đừng bỏ.
            .finally(() => setPending((p) => (p === ids ? null : p)));
        }}
        onToggle={(inst, on) =>
          void s.run(() => api.setInstanceEnabled(inst.id, on))
        }
        onEdit={(inst) => setEditing(inst.id)}
        onExport={(inst, p) =>
          void s.run(() =>
            api.exportInstance(inst.id, `${p.id}-${p.version}.zip`),
          )
        }
        onRetry={(inst) => void s.run(() => api.retryInstance(inst.id))}
        onRemove={(inst) =>
          void s.run(async () => {
            if (editing === inst.id) setEditing(null);
            await api.removeInstance(inst.id);
          })
        }
      />

      <div className="add-instance">
        <select
          data-add-plugin
          value={toAdd}
          onChange={(e) => setToAdd(e.target.value)}
        >
          <option value="">{t("scenes.addPlaceholder", lang)}</option>
          {s.plugins.map((p) => (
            <option key={p.id} value={p.id}>
              {pick(p.name, lang, p.id)} {p.version}
            </option>
          ))}
        </select>
        <button
          type="button"
          disabled={!toAdd}
          onClick={() => void s.run(() => api.addInstance(toAdd))}
        >
          {t("scenes.add", lang)}
        </button>
      </div>

      {editingInst && editingPlugin && (
        <InstanceEditor
          key={editingInst.id}
          instance={editingInst}
          plugin={editingPlugin}
          lang={lang}
          fonts={s.fonts}
          onChange={(key, value) =>
            s.run(() =>
              api.updateInstanceValues(editingInst.id, { [key]: value }),
            )
          }
          onPickImage={(key) =>
            void s.run(() => api.pickAndSetImage(editingInst.id, key))
          }
          onLayout={(l) =>
            s.run(() => api.setInstanceLayout(editingInst.id, l))
          }
          onOpacity={(v) =>
            s.run(() => api.setInstanceOpacity(editingInst.id, v))
          }
          onInteractive={(v) =>
            void s.run(() => api.setInstanceInteractive(editingInst.id, v))
          }
          onClose={() => setEditing(null)}
        />
      )}
    </div>
  );
}
