// Mỗi loại tùy chỉnh (spec mục 4) có một control. Thêm loại mới = thêm một dòng ở đây.
import type { ReactElement } from "react";
import type { SettingDef, SettingKind } from "../api/client";
import { pick, t, type Lang } from "../i18n";
import { Switch } from "../ui/Switch";
import { NumberBox } from "./NumberBox";
import { useDraft } from "./useDraft";
import { useLatest } from "./useLatest";

export interface ControlProps<
  K extends SettingKind["type"] = SettingKind["type"],
> {
  def: SettingDef & { kind: Extract<SettingKind, { type: K }> };
  value: unknown;
  lang: Lang;
  fonts: string[];
  /** Resolve khi `value` đã là giá trị mới lưu. */
  onChange(value: unknown): Promise<unknown> | void;
  onPickImage(): void;
}

type Control = (p: ControlProps) => ReactElement;

const str = (v: unknown, d: string) => (typeof v === "string" ? v : d);
const num = (v: unknown, d: number) =>
  typeof v === "number" && Number.isFinite(v) ? v : d;

function TextControl({ def, value, lang, onChange }: ControlProps<"text">) {
  const k = def.kind;
  const d = useDraft(str(value, k.default), onChange);
  return (
    <input
      type="text"
      className="input"
      {...d}
      maxLength={k.maxLength ?? undefined}
      placeholder={k.placeholder ? pick(k.placeholder, lang, "") : undefined}
    />
  );
}

function TextareaControl({ def, value, onChange }: ControlProps<"textarea">) {
  const d = useDraft(str(value, def.kind.default), onChange);
  return (
    <textarea
      className="input"
      {...d}
      maxLength={def.kind.maxLength ?? undefined}
      rows={3}
    />
  );
}

function NumberControl({ def, value, onChange }: ControlProps<"number">) {
  const k = def.kind;
  // Ô số cũng cần nháp: gõ "1." hay xóa hết tạm thời không phải số hợp lệ.
  const d = useDraft(String(num(value, k.default)), (s) => {
    const n = Number(s);
    if (s.trim() !== "" && Number.isFinite(n)) onChange(n);
  });
  return (
    <input
      type="number"
      className="input"
      {...d}
      min={k.min ?? undefined}
      max={k.max ?? undefined}
      step={k.step ?? "any"}
    />
  );
}

function RangeControl({ def, value, lang, onChange }: ControlProps<"range">) {
  const { min, max, step, default: initial } = def.kind;
  const [shown, change] = useLatest(num(value, initial), onChange);
  const set = (v: number) => change(() => v);
  return (
    <span className="range">
      <input
        type="range"
        min={min}
        max={max}
        step={step}
        value={shown}
        onChange={(e) => set(Number(e.target.value))}
      />
      <NumberBox
        aria-label={pick(def.label, lang, def.key)}
        min={min}
        max={max}
        step={step}
        value={shown}
        onChange={set}
      />
    </span>
  );
}

function BooleanControl({ def, value, onChange }: ControlProps<"boolean">) {
  const v = typeof value === "boolean" ? value : def.kind.default;
  return <Switch checked={v} onChange={onChange} />;
}

function SelectControl({ def, value, lang, onChange }: ControlProps<"select">) {
  return (
    <select
      className="input"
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
  const [shown, change] = useLatest(str(value, def.kind.default), onChange);
  return (
    <input
      type="color"
      className="input color"
      value={shown}
      onChange={(e) => {
        const v = e.target.value;
        change(() => v);
      }}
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
    <span className="image">
      <span className="image-name">
        {imageName(value, def.kind.default) ?? t("form.noImage", lang)}
      </span>
      <button type="button" className="btn" onClick={onPickImage}>
        {t("form.pickImage", lang)}
      </button>
    </span>
  );
}

function FontControl({ def, value, fonts, onChange }: ControlProps<"font">) {
  const v = str(value, def.kind.default);
  // Font đang chọn có thể không còn trên máy: vẫn hiện để không mất giá trị.
  const list = fonts.includes(v) ? fonts : [v, ...fonts];
  return (
    <select
      className="input"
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
