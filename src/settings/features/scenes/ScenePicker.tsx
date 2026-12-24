// Chọn, tạo, đổi tên, xóa cảnh.
import { useState } from "react";
import type { SceneBook, ScenesApi } from "../../api/client";
import { t, type Lang } from "../../i18n";

export function ScenePicker({
  book,
  api,
  lang,
  run,
}: {
  book: SceneBook;
  api: ScenesApi;
  lang: Lang;
  run(op: () => Promise<unknown>): Promise<boolean>;
}) {
  // Ô tên mở cho việc tạo hay đổi tên. Giữ id cảnh lúc mở, phòng khi cảnh đổi giữa chừng.
  const [form, setForm] = useState<{ rename: string | null } | null>(null);
  const [name, setName] = useState("");
  const [deleting, setDeleting] = useState<{ id: string; name: string } | null>(
    null,
  );
  const active = { id: book.activeSceneId, name: book.activeSceneName };

  return (
    <div className="scene-picker">
      <select
        data-scene
        aria-label={t("scenes.title", lang)}
        value={active.id}
        onChange={(e) => {
          const id = e.target.value;
          void run(() => api.setActiveScene(id));
        }}
      >
        {book.scenes.map((s) => (
          <option key={s.id} value={s.id}>
            {s.name}
          </option>
        ))}
      </select>
      <button
        type="button"
        data-scene-new
        onClick={() => {
          setName("");
          setForm({ rename: null });
        }}
      >
        {t("scenes.new", lang)}
      </button>
      <button
        type="button"
        data-scene-rename
        onClick={() => {
          setName(active.name);
          setForm({ rename: active.id });
        }}
      >
        {t("scenes.rename", lang)}
      </button>
      <button
        type="button"
        data-scene-delete
        disabled={book.scenes.length < 2}
        onClick={() => setDeleting(active)}
      >
        {t("scenes.delete", lang)}
      </button>

      {form && (
        <form
          data-scene-form
          onSubmit={(e) => {
            e.preventDefault();
            const { rename } = form;
            const wanted = name.trim();
            void run(async () => {
              if (rename) await api.renameScene(rename, wanted);
              else await api.setActiveScene(await api.createScene(wanted));
              // Lỗi thì giữ form, khỏi phải gõ lại tên.
              setForm(null);
            });
          }}
        >
          <input
            data-scene-name
            autoFocus
            required
            maxLength={40}
            aria-label={t("scenes.name", lang)}
            placeholder={t("scenes.name", lang)}
            value={name}
            onChange={(e) => setName(e.target.value)}
          />
          <button type="submit">{t("save", lang)}</button>
          <button type="button" onClick={() => setForm(null)}>
            {t("cancel", lang)}
          </button>
        </form>
      )}

      {deleting && (
        <div role="alertdialog">
          <p>{t("scenes.deleteAsk", lang, { name: deleting.name })}</p>
          <button
            type="button"
            data-confirm-delete
            onClick={() => {
              setDeleting(null);
              void run(() => api.deleteScene(deleting.id));
            }}
          >
            {t("scenes.delete", lang)}
          </button>
          <button type="button" onClick={() => setDeleting(null)}>
            {t("cancel", lang)}
          </button>
        </div>
      )}
    </div>
  );
}
