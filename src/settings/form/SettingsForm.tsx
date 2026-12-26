// Form tự sinh từ `settings` của manifest. Đổi gì gọi `onChange` ngay (không có nút Lưu).
import type { SettingDef, Values } from "../api/client";
import { pick, type Lang } from "../i18n";
import { controlFor } from "./controlRegistry";

export interface SettingsFormProps {
  defs: SettingDef[];
  values: Values;
  lang: Lang;
  fonts: string[];
  onChange(key: string, value: unknown): Promise<unknown> | void;
  onPickImage(key: string): void;
}

/** Có tùy chỉnh nào khác mặc định không (để hiện nút "Đặt lại mặc định"). */
export function isChanged(defs: SettingDef[], values: Values): boolean {
  return defs.some(({ key, kind }) => {
    const v = values[key];
    if (v === undefined || v === null || kind.type === "unsupported") {
      return false;
    }
    // Ảnh lưu dạng `{ kind: "bundled" | "userFile", path }`.
    if (typeof v === "object") {
      const image = v as { kind?: unknown; path?: unknown };
      return image.kind !== "bundled" || image.path !== kind.default;
    }
    return v !== kind.default;
  });
}

export function SettingsForm({
  defs,
  values,
  lang,
  fonts,
  onChange,
  onPickImage,
}: SettingsFormProps) {
  return (
    <div className="settings-form">
      {defs.map((def) => {
        const Control = controlFor(def.kind.type);
        const desc = def.description ? pick(def.description, lang, "") : "";
        return (
          <label
            key={def.key}
            className="setting"
            data-setting={def.key}
            data-type={def.kind.type}
          >
            <span className="setting-label">
              {pick(def.label, lang, def.key)}
            </span>
            <Control
              def={def}
              value={values[def.key]}
              lang={lang}
              fonts={fonts}
              onChange={(v) => onChange(def.key, v)}
              onPickImage={() => onPickImage(def.key)}
            />
            {desc && <small className="setting-desc">{desc}</small>}
          </label>
        );
      })}
    </div>
  );
}
