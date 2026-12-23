// Sửa tùy chỉnh của một instance bằng form tự sinh.
import type { Instance, Layout, Plugin } from "../../api/client";
import { SettingsForm } from "../../form/SettingsForm";
import { pick, t, type Lang } from "../../i18n";
import { PlacementFields } from "./PlacementFields";

export interface InstanceEditorProps {
  instance: Instance;
  plugin: Plugin;
  lang: Lang;
  fonts: string[];
  /** Các hàm đổi giá trị resolve khi `instance` đã là bản mới lưu. */
  onChange(key: string, value: unknown): Promise<unknown> | void;
  onPickImage(key: string): void;
  onLayout(l: Layout): Promise<unknown> | void;
  onOpacity(v: number): Promise<unknown> | void;
  onInteractive(v: boolean): void;
  onClose(): void;
}

export function InstanceEditor({
  instance,
  plugin,
  lang,
  fonts,
  onChange,
  onPickImage,
  onLayout,
  onOpacity,
  onInteractive,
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
      <PlacementFields
        instance={instance}
        plugin={plugin}
        lang={lang}
        onLayout={onLayout}
        onOpacity={onOpacity}
        onInteractive={onInteractive}
      />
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
