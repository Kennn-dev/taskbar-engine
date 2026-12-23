// Tab Cảnh tối giản (Task 9): danh sách instance của cảnh đang chạy, thêm/gỡ/bật/tắt, sửa tùy chỉnh.
import { useState } from "react";
import type { ScenesApi } from "../../api/client";
import { pick, t, type Lang } from "../../i18n";
import { InstanceEditor } from "./InstanceEditor";
import { useScenes } from "./useScenes";

export function ScenesTab({ api }: { api: ScenesApi }) {
  const s = useScenes(api);
  const [toAdd, setToAdd] = useState("");
  const [editing, setEditing] = useState<string | null>(null);

  if (!s.book) {
    return (
      <>
        {s.error && <p role="alert">{s.error}</p>}
        <p>{t("loading")}</p>
      </>
    );
  }

  const lang: Lang = s.book.language === "en" ? "en" : "vi";
  const pluginOf = (id: string) => s.plugins.find((p) => p.id === id);
  const editingInst = s.book.instances.find((i) => i.id === editing);
  const editingPlugin = editingInst && pluginOf(editingInst.pluginId);

  return (
    <div className="scenes-tab">
      <h2>{s.book.activeSceneName}</h2>
      {s.error && (
        <p role="alert" onClick={s.clearError}>
          {s.error}
        </p>
      )}

      {s.book.instances.length === 0 && <p>{t("scenes.empty", lang)}</p>}
      <ul className="instances">
        {[...s.book.instances].reverse().map((inst) => {
          const p = pluginOf(inst.pluginId);
          return (
            <li key={inst.id} data-instance={inst.id} data-status={inst.status}>
              <label>
                <input
                  type="checkbox"
                  checked={inst.enabled}
                  onChange={(e) =>
                    void s.run(() =>
                      api.setInstanceEnabled(inst.id, e.target.checked),
                    )
                  }
                />
                <span>{p ? pick(p.name, lang, p.id) : inst.pluginId}</span>
              </label>
              {inst.status === "missing" && (
                <small>{t("scenes.missing", lang)}</small>
              )}
              {inst.status === "failed" && (
                <small>{t("scenes.failed", lang)}</small>
              )}
              {p && p.settings.length > 0 && (
                <button
                  type="button"
                  data-edit
                  onClick={() => setEditing(inst.id)}
                >
                  {t("scenes.edit", lang)}
                </button>
              )}
              {p && (
                <button
                  type="button"
                  data-export
                  onClick={() =>
                    void s.run(() =>
                      api.exportInstance(inst.id, `${p.id}-${p.version}.zip`),
                    )
                  }
                >
                  {t("scenes.export", lang)}
                </button>
              )}
              <button
                type="button"
                data-remove
                onClick={() =>
                  void s.run(async () => {
                    if (editing === inst.id) setEditing(null);
                    await api.removeInstance(inst.id);
                  })
                }
              >
                {t("scenes.remove", lang)}
              </button>
            </li>
          );
        })}
      </ul>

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
          instance={editingInst}
          plugin={editingPlugin}
          lang={lang}
          fonts={s.fonts}
          onChange={(key, value) =>
            void s.run(() =>
              api.updateInstanceValues(editingInst.id, { [key]: value }),
            )
          }
          onPickImage={(key) =>
            void s.run(() => api.pickAndSetImage(editingInst.id, key))
          }
          onClose={() => setEditing(null)}
        />
      )}
    </div>
  );
}
