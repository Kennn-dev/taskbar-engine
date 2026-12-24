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
