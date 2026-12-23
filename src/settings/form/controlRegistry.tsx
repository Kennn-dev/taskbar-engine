// Mỗi loại tùy chỉnh (spec mục 4) có một control. Thêm loại mới = thêm một dòng ở đây.
import { useEffect, useRef, useState, type ReactElement } from "react";
import type { SettingDef, SettingKind } from "../api/client";
import { pick, t, type Lang } from "../i18n";
import { Slider } from "./Slider";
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

/**
 * Bản nháp cho ô gõ chữ. Giá trị từ Rust về chậm (IPC + lưu file), nên ô giữ chữ
 * đang gõ; chỉ nhận lại giá trị từ props khi ô không có focus. Trong lúc bộ gõ
 * (Telex/Unikey, IME) đang ghép chữ thì chưa gửi, gửi một lần khi ghép xong.
 */
function useDraft(external: string, send: (v: string) => void) {
  const [draft, setDraft] = useState(external);
  const focused = useRef(false);
  const composing = useRef(false);
  useEffect(() => {
    if (!focused.current) setDraft(external);
  }, [external]);
  return {
    value: draft,
    onFocus: () => {
      focused.current = true;
    },
    onBlur: () => {
      focused.current = false;
      setDraft(external);
    },
    onCompositionStart: () => {
      composing.current = true;
    },
    onCompositionEnd: (e: { currentTarget: { value: string } }) => {
      composing.current = false;
      send(e.currentTarget.value);
    },
    onChange: (e: { target: { value: string } }) => {
      setDraft(e.target.value);
      if (!composing.current) send(e.target.value);
    },
  };
}

function TextControl({ def, value, lang, onChange }: ControlProps<"text">) {
  const k = def.kind;
  const d = useDraft(str(value, k.default), onChange);
  return (
    <input
      type="text"
      {...d}
      maxLength={k.maxLength ?? undefined}
      placeholder={k.placeholder ? pick(k.placeholder, lang, "") : undefined}
    />
  );
}

function TextareaControl({ def, value, onChange }: ControlProps<"textarea">) {
  const d = useDraft(str(value, def.kind.default), onChange);
  return (
    <textarea {...d} maxLength={def.kind.maxLength ?? undefined} rows={3} />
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
      {...d}
      min={k.min ?? undefined}
      max={k.max ?? undefined}
      step={k.step ?? "any"}
    />
  );
}

function RangeControl({ def, value, onChange }: ControlProps<"range">) {
  const k = def.kind;
  const v = num(value, k.default);
  return (
    <Slider
      value={v}
      min={k.min}
      max={k.max}
      step={k.step}
      onChange={onChange}
    />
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
  const [shown, change] = useLatest(str(value, def.kind.default), onChange);
  return (
    <input
      type="color"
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
