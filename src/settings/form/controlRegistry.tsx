// Mỗi loại tùy chỉnh (spec mục 4) có một control. Thêm loại mới = thêm một dòng ở đây.
import type { ReactElement } from "react";
import type { SettingDef, SettingKind } from "../api/client";
import { pick, t, type Lang } from "../i18n";

export interface ControlProps<
  K extends SettingKind["type"] = SettingKind["type"],
> {
  def: SettingDef & { kind: Extract<SettingKind, { type: K }> };
  value: unknown;
  lang: Lang;
  fonts: string[];
  onChange(value: unknown): void;
  onPickImage(): void;
}

type Control = (p: ControlProps) => ReactElement;

const str = (v: unknown, d: string) => (typeof v === "string" ? v : d);
const num = (v: unknown, d: number) =>
  typeof v === "number" && Number.isFinite(v) ? v : d;

function TextControl({ def, value, lang, onChange }: ControlProps<"text">) {
  const k = def.kind;
  return (
    <input
      type="text"
      value={str(value, k.default)}
      maxLength={k.maxLength ?? undefined}
      placeholder={k.placeholder ? pick(k.placeholder, lang, "") : undefined}
      onChange={(e) => onChange(e.target.value)}
    />
  );
}

function TextareaControl({ def, value, onChange }: ControlProps<"textarea">) {
  return (
    <textarea
      value={str(value, def.kind.default)}
      maxLength={def.kind.maxLength ?? undefined}
      rows={3}
      onChange={(e) => onChange(e.target.value)}
    />
  );
}

function NumberControl({ def, value, onChange }: ControlProps<"number">) {
  const k = def.kind;
  return (
    <input
      type="number"
      value={num(value, k.default)}
      min={k.min ?? undefined}
      max={k.max ?? undefined}
      step={k.step ?? "any"}
      onChange={(e) => {
        const n = e.target.valueAsNumber;
        if (Number.isFinite(n)) onChange(n);
      }}
    />
  );
}

function RangeControl({ def, value, onChange }: ControlProps<"range">) {
  const k = def.kind;
  const v = num(value, k.default);
  return (
    <>
      <input
        type="range"
        value={v}
        min={k.min}
        max={k.max}
        step={k.step}
        onChange={(e) => onChange(e.target.valueAsNumber)}
      />
      <output>{v}</output>
    </>
  );
}

function BooleanControl({ def, value, onChange }: ControlProps<"boolean">) {
  const v = typeof value === "boolean" ? value : def.kind.default;
  return (
    <input
      type="checkbox"
      checked={v}
      onChange={(e) => onChange(e.target.checked)}
    />
  );
}

function SelectControl({ def, value, lang, onChange }: ControlProps<"select">) {
  return (
    <select
      value={str(value, def.kind.default)}
      onChange={(e) => onChange(e.target.value)}
    >
      {def.kind.options.map((o) => (
        <option key={o.value} value={o.value}>
          {pick(o.label, lang, o.value)}
        </option>
      ))}
    </select>
  );
}

function ColorControl({ def, value, onChange }: ControlProps<"color">) {
  return (
    <input
      type="color"
      value={str(value, def.kind.default)}
      onChange={(e) => onChange(e.target.value)}
    />
  );
}

function imageName(value: unknown, fallback: string | null): string | null {
  if (
    typeof value === "object" &&
    value !== null &&
    typeof (value as { path?: unknown }).path === "string"
  ) {
    return (value as { path: string }).path;
  }
  return fallback;
}

function ImageControl({
  def,
  value,
  lang,
  onPickImage,
}: ControlProps<"image">) {
  return (
    <>
      <span>
        {imageName(value, def.kind.default) ?? t("form.noImage", lang)}
      </span>
      <button type="button" onClick={onPickImage}>
        {t("form.pickImage", lang)}
      </button>
    </>
  );
}

function FontControl({ def, value, fonts, onChange }: ControlProps<"font">) {
  const v = str(value, def.kind.default);
  // Font đang chọn có thể không còn trên máy: vẫn hiện để không mất giá trị.
  const list = fonts.includes(v) ? fonts : [v, ...fonts];
  return (
    <select
      value={v}
      onChange={(e) => onChange(e.target.value)}
      style={{ fontFamily: v }}
    >
      {list.map((f) => (
        <option key={f} value={f} style={{ fontFamily: f }}>
          {f}
        </option>
      ))}
    </select>
  );
}

function UnsupportedControl({ def, lang }: ControlProps<"unsupported">) {
  return <em>{t("form.unsupported", lang, { type: def.kind.typeName })}</em>;
}

export const controlRegistry: Record<string, Control> = {
  text: TextControl as Control,
  textarea: TextareaControl as Control,
  number: NumberControl as Control,
  range: RangeControl as Control,
  boolean: BooleanControl as Control,
  select: SelectControl as Control,
  color: ColorControl as Control,
  image: ImageControl as Control,
  font: FontControl as Control,
};

/** Control cho một tùy chỉnh; loại lạ dùng bản "chưa hỗ trợ". */
export function controlFor(type: string): Control {
  return controlRegistry[type] ?? (UnsupportedControl as Control);
}
