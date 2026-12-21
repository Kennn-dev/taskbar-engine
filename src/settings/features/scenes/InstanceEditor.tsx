// Sửa tùy chỉnh của một instance bằng form tự sinh.
import type { Instance, Plugin } from "../../api/client";
import { SettingsForm } from "../../form/SettingsForm";
import { pick, t, type Lang } from "../../i18n";

export interface InstanceEditorProps {
  instance: Instance;
  plugin: Plugin;
  lang: Lang;
  fonts: string[];
  onChange(key: string, value: unknown): void;
  onPickImage(key: string): void;
  onClose(): void;
}

export function InstanceEditor({
  instance,
  plugin,
  lang,
  fonts,
  onChange,
  onPickImage,
  onClose,
}: InstanceEditorProps) {
  return (
    <section className="instance-editor" data-editor={instance.id}>
      <header>
        <h3>{pick(plugin.name, lang, plugin.id)}</h3>
        <button type="button" onClick={onClose}>
          {t("form.close", lang)}
        </button>
      </header>
      <SettingsForm
        defs={plugin.settings}
        values={instance.values}
        lang={lang}
        fonts={fonts}
        onChange={onChange}
        onPickImage={onPickImage}
      />
    </section>
  );
}
