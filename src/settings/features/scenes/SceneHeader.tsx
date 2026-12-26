// Đầu cột cảnh: tên cảnh kèm menu, hoặc ô đổi tên.
import { useEffect, useRef, useState, type FormEvent } from "react";
import type { SceneBook } from "../../api/client";
import { t } from "../../i18n";
import { Fading } from "../../ui/Fading";
import { ChevronIcon } from "../../ui/icons";
import { AVATAR_TYPES } from "./avatar";

const MAX_NAME = 40;

function RenameForm({
  name,
  onSave,
  onClose,
}: {
  name: string;
  onSave(name: string): Promise<boolean>;
  onClose(): void;
}) {
  const [draft, setDraft] = useState(name);
  const input = useRef<HTMLInputElement>(null);
  useEffect(() => input.current?.select(), []);
  const submit = async (e: FormEvent) => {
    e.preventDefault();
    const next = draft.trim();
    // Lưu không được thì giữ ô và chữ đang gõ.
    if (!next || next === name || (await onSave(next))) onClose();
  };
  return (
    <form className="rename" data-scene-form onSubmit={(e) => void submit(e)}>
      <input
        ref={input}
        autoFocus
        className="input"
        data-scene-name
        aria-label={t("scene.name")}
        maxLength={MAX_NAME}
        value={draft}
        onChange={(e) => setDraft(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === "Escape") onClose();
        }}
      />
      <button type="submit" className="btn primary">
        {t("save")}
      </button>
    </form>
  );
}

export function SceneHeader({
  book,
  renaming,
  onRenaming,
  onRename,
  onAvatar,
  onAdd,
  onDelete,
}: {
  book: SceneBook;
  renaming: boolean;
  onRenaming(on: boolean): void;
  onRename(name: string): Promise<boolean>;
  /** File vừa chọn, hoặc `null` để bỏ ảnh. */
  onAvatar(sceneId: string, file: File | null): void;
  onAdd(): void;
  onDelete(): void;
}) {
  const [open, setOpen] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  const button = useRef<HTMLButtonElement>(null);
  const wasRenaming = useRef(renaming);
  const file = useRef<HTMLInputElement>(null);
  // Khay có thể đổi cảnh lúc đang chọn file: ảnh vẫn thuộc cảnh đã bấm.
  const forScene = useRef("");
  const hasAvatar = book.scenes.some(
    (s) => s.id === book.activeSceneId && s.avatar,
  );
  const last = book.scenes.length < 2;

  useEffect(() => {
    if (wasRenaming.current && !renaming) button.current?.focus();
    wasRenaming.current = renaming;
  }, [renaming]);

  useEffect(() => {
    if (!open) return;
    const outside = (e: PointerEvent) => {
      if (!box.current?.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener("pointerdown", outside);
    return () => document.removeEventListener("pointerdown", outside);
  }, [open]);

  if (renaming) {
    return (
      <RenameForm
        key={book.activeSceneId}
        name={book.activeSceneName}
        onSave={onRename}
        onClose={() => onRenaming(false)}
      />
    );
  }
  const item = (act: () => void) => () => {
    setOpen(false);
    act();
  };
  return (
    <div
      ref={box}
      className="scene-header"
      onKeyDown={(e) => {
        if (e.key !== "Escape" || !open) return;
        setOpen(false);
        button.current?.focus();
      }}
      onBlur={(e) => {
        if (e.relatedTarget && !e.currentTarget.contains(e.relatedTarget)) {
          setOpen(false);
        }
      }}
    >
      <button
        ref={button}
        type="button"
        className="scene-title"
        data-menu
        aria-expanded={open}
        onClick={() => setOpen(!open)}
      >
        <span>
          <strong key={book.activeSceneId} data-scene-title>{book.activeSceneName}</strong>
          <small className={book.global.enabled ? "live" : ""}>
            {t(book.global.enabled ? "scene.live" : "scene.off")}
          </small>
        </span>
        <ChevronIcon />
      </button>
      <input
        ref={file}
        type="file"
        hidden
        data-avatar-file
        accept={AVATAR_TYPES}
        onChange={(e) => {
          const picked = e.target.files?.[0];
          e.target.value = ""; // chọn lại đúng file cũ vẫn phải nhận
          if (picked) onAvatar(forScene.current, picked);
        }}
      />
      {open && (
        <Fading className="menu">
          <button type="button" data-scene-add onClick={item(onAdd)}>
            {t("scene.add")}
          </button>
          <button
            type="button"
            data-scene-rename
            onClick={item(() => onRenaming(true))}
          >
            {t("scene.rename")}
          </button>
          <button
            type="button"
            data-scene-avatar
            onClick={item(() => {
              forScene.current = book.activeSceneId;
              file.current?.click();
            })}
          >
            {t("scene.avatar")}
          </button>
          {hasAvatar && (
            <button
              type="button"
              data-scene-avatar-remove
              onClick={item(() => onAvatar(book.activeSceneId, null))}
            >
              {t("scene.avatarRemove")}
            </button>
          )}
          <button
            type="button"
            className="red"
            data-scene-delete
            disabled={last}
            onClick={item(onDelete)}
          >
            {t("scene.delete")}
          </button>
          {last && <p>{t("scene.lastOne")}</p>}
        </Fading>
      )}
    </div>
  );
}
