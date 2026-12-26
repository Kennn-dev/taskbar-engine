// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { isChanged, SettingsForm } from "./SettingsForm";
import { controlRegistry } from "./controlRegistry";
import type { SettingDef } from "../api/client";

afterEach(cleanup);

const L = (vi_: string | null, en: string | null) => ({ vi: vi_, en });

const defs: SettingDef[] = [
  {
    key: "label",
    label: L("Nhãn", "Label"),
    description: null,
    kind: { type: "text", default: "x", maxLength: 10, placeholder: null },
  },
  {
    key: "note",
    label: L("Ghi chú", "Note"),
    description: null,
    kind: { type: "textarea", default: "", maxLength: null },
  },
  {
    key: "count",
    label: L("Số", "Count"),
    description: null,
    kind: { type: "number", default: 3, min: 0, max: 10, step: 1 },
  },
  {
    key: "speed",
    label: L("Tốc độ", "Speed"),
    description: null,
    kind: { type: "range", default: 4, min: 1, max: 10, step: 0.5 },
  },
  {
    key: "on",
    label: L("Bật", "On"),
    description: null,
    kind: { type: "boolean", default: true },
  },
  {
    key: "mode",
    label: L("Chế độ", "Mode"),
    description: null,
    kind: {
      type: "select",
      default: "a",
      options: [
        { value: "a", label: L("Chữ", "Text") },
        { value: "b", label: L("Hộp", "Box") },
      ],
    },
  },
  {
    key: "color",
    label: L("Màu", "Color"),
    description: null,
    kind: { type: "color", default: "#00ff88" },
  },
  {
    key: "pic",
    label: L("Ảnh", "Picture"),
    description: null,
    kind: { type: "image", default: "dot.png" },
  },
  {
    key: "font",
    label: L("Phông", "Font"),
    description: null,
    kind: { type: "font", default: "Segoe UI" },
  },
];

function setup(over: Partial<Parameters<typeof SettingsForm>[0]> = {}) {
  const onChange = vi.fn();
  const onPickImage = vi.fn();
  render(
    <SettingsForm
      defs={defs}
      values={{}}
      lang="vi"
      onChange={onChange}
      onPickImage={onPickImage}
      fonts={["Arial", "Segoe UI"]}
      {...over}
    />,
  );
  return { onChange, onPickImage };
}

const field = (key: string, sel: string) =>
  document.querySelector(`[data-setting="${key}"] ${sel}`) as HTMLInputElement;

describe("SettingsForm", () => {
  it("renders_control_per_type_from_registry", () => {
    setup();
    for (const t of [
      "text",
      "textarea",
      "number",
      "range",
      "boolean",
      "select",
      "color",
      "image",
      "font",
    ]) {
      expect(controlRegistry[t]).toBeDefined();
    }
    for (const d of defs) {
      expect(
        document.querySelector(
          `[data-setting="${d.key}"][data-type="${d.kind.type}"]`,
        ),
      ).not.toBeNull();
    }
  });

  it("unsupported_setting_shows_notice_keeps_default", () => {
    const { onChange } = setup({
      defs: [
        {
          key: "x",
          label: L("Lạ", "Odd"),
          description: null,
          kind: { type: "unsupported", typeName: "slider3d", default: 5 },
        },
      ],
    });
    expect(screen.getByText(/app chưa hỗ trợ tùy chỉnh này/)).toBeTruthy();
    expect(field("x", "input")).toBeNull();
    expect(onChange).not.toHaveBeenCalled();
  });

  it("range_respects_step", () => {
    setup();
    const input = field("speed", "input");
    expect(input.type).toBe("range");
    expect(input.step).toBe("0.5");
    expect(input.min).toBe("1");
    expect(input.max).toBe("10");
    expect(input.value).toBe("4");
  });

  it("select_localized_labels", () => {
    setup({ lang: "en" });
    const options = [
      ...document.querySelectorAll('[data-setting="mode"] option'),
    ].map((o) => o.textContent);
    expect(options).toEqual(["Text", "Box"]);
  });

  it("label_fallback_vi_en_key", () => {
    setup({
      defs: [
        {
          key: "a",
          label: L(null, "Only English"),
          description: null,
          kind: { type: "boolean", default: false },
        },
        {
          key: "b",
          label: L(null, null),
          description: null,
          kind: { type: "boolean", default: false },
        },
        {
          key: "c",
          label: L("Tiếng Việt", "English"),
          description: null,
          kind: { type: "boolean", default: false },
        },
      ],
    });
    expect(screen.getByText("Only English")).toBeTruthy();
    expect(screen.getByText("b")).toBeTruthy();
    expect(screen.getByText("Tiếng Việt")).toBeTruthy();
  });

  it("onChange_immediate", () => {
    const { onChange } = setup({ values: { on: true, count: 3 } });
    fireEvent.click(field("on", "input"));
    expect(onChange).toHaveBeenLastCalledWith("on", false);
    fireEvent.change(field("count", "input"), { target: { value: "7" } });
    expect(onChange).toHaveBeenLastCalledWith("count", 7);
    fireEvent.change(field("font", "select"), { target: { value: "Arial" } });
    expect(onChange).toHaveBeenLastCalledWith("font", "Arial");
  });

  it("text_keeps_typed_value_before_roundtrip", () => {
    // Rust chưa trả giá trị mới (props không đổi): ô vẫn phải giữ chữ đang gõ.
    const { onChange } = setup({ values: { label: "" } });
    const input = field("label", "input");
    input.focus();
    fireEvent.change(input, { target: { value: "a" } });
    fireEvent.change(input, { target: { value: "ab" } });
    expect(input.value).toBe("ab");
    expect(onChange).toHaveBeenLastCalledWith("label", "ab");
  });

  it("ime_composition_sends_only_final_text", () => {
    const { onChange } = setup({ values: { label: "" } });
    const input = field("label", "input");
    input.focus();
    fireEvent.compositionStart(input);
    fireEvent.change(input, { target: { value: "vie" } });
    expect(onChange).not.toHaveBeenCalled();
    fireEvent.change(input, { target: { value: "việt" } });
    fireEvent.compositionEnd(input);
    expect(onChange).toHaveBeenLastCalledWith("label", "việt");
    expect(input.value).toBe("việt");
  });

  it("number_partial_input_not_sent", () => {
    const { onChange } = setup({ values: { count: 3 } });
    const input = field("count", "input");
    input.focus();
    fireEvent.change(input, { target: { value: "" } });
    expect(onChange).not.toHaveBeenCalled();
  });

  it("blur_resyncs_to_value_from_rust", () => {
    const props = {
      defs,
      lang: "vi" as const,
      fonts: [],
      onChange: vi.fn(),
      onPickImage: vi.fn(),
    };
    const { rerender } = render(
      <SettingsForm {...props} values={{ count: 3 }} />,
    );
    const input = field("count", "input");
    input.focus();
    fireEvent.change(input, { target: { value: "99" } });
    // Rust kẹp về max = 10: đang gõ thì giữ chữ của người dùng, rời ô thì theo Rust.
    rerender(<SettingsForm {...props} values={{ count: 10 }} />);
    expect(input.value).toBe("99");
    fireEvent.blur(input);
    expect(input.value).toBe("10");
  });

  it("external_change_applies_when_not_focused", () => {
    const props = {
      defs,
      lang: "vi" as const,
      fonts: [],
      onChange: vi.fn(),
      onPickImage: vi.fn(),
    };
    const { rerender } = render(
      <SettingsForm {...props} values={{ label: "a" }} />,
    );
    rerender(<SettingsForm {...props} values={{ label: "từ Rust" }} />);
    expect(field("label", "input").value).toBe("từ Rust");
  });

  it("image_calls_onPickImage", () => {
    const { onPickImage, onChange } = setup({
      values: { pic: { kind: "userFile", path: "abc.png" } },
    });
    expect(screen.getByText("abc.png")).toBeTruthy();
    fireEvent.click(field("pic", "button"));
    expect(onPickImage).toHaveBeenCalledWith("pic");
    expect(onChange).not.toHaveBeenCalled();
  });

  it("range_number_box_snaps_to_a_step_inside_the_limits", () => {
    const { onChange } = setup();
    const box = field("speed", 'input[type="number"]');
    expect(box.value).toBe("4");
    fireEvent.change(box, { target: { value: "11" } });
    expect(onChange).not.toHaveBeenCalled();
    fireEvent.change(box, { target: { value: "2.7" } });
    expect(onChange).toHaveBeenLastCalledWith("speed", 2.5);
  });

  it("changed_only_when_a_value_differs_from_its_default", () => {
    expect(isChanged(defs, {})).toBe(false);
    const same = {
      label: "x",
      speed: 4,
      on: true,
      pic: { kind: "bundled", path: "dot.png" },
    };
    expect(isChanged(defs, same)).toBe(false);
    expect(isChanged(defs, { ...same, speed: 4.5 })).toBe(true);
    const own = { kind: "userFile", path: "dot.png" };
    expect(isChanged(defs, { ...same, pic: own })).toBe(true);
    // Giá trị cũ của một tùy chỉnh plugin không còn: đặt lại cũng không đổi gì.
    expect(isChanged(defs, { gone: 1 })).toBe(false);
  });
});
