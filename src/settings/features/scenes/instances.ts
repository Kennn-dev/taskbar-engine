// Những câu hỏi nhỏ về các plugin trong cảnh, dùng chung cho danh sách, bản đồ và bảng sửa.
import type { Instance, Plugin } from "../../api/client";
import { getLang, pick } from "../../i18n";

export type LayerState = "running" | "paused" | "off" | "failed" | "missing";

export function stateOf(inst: Instance, masterOn: boolean): LayerState {
  if (inst.status === "missing") return "missing";
  if (!inst.enabled) return "off";
  if (inst.status === "failed") return "failed";
  return masterOn ? "running" : "paused";
}

/** Plugin nhận ảnh thì thêm được nhiều ảnh một lần, mỗi ảnh một bản. */
export const takesImages = (p: Plugin | undefined) =>
  !!p?.settings.some((s) => s.kind.type === "image");

export const nameOfPlugin = (p: Plugin | undefined, id: string) =>
  pick(p?.name, getLang(), id);

/**
 * Tên từng instance: tên riêng của nó (ví dụ tên file ảnh), không có thì tên plugin; cùng một plugin dùng nhiều lần thì đánh số từ lớp dưới lên.
 */
export function namesOf(
  instances: Instance[],
  pluginOf: (id: string) => Plugin | undefined,
): Map<string, string> {
  const seen = new Map<string, number>();
  const names = new Map<string, string>();
  for (const { id, pluginId, label } of instances) {
    if (label) {
      names.set(id, label);
      continue;
    }
    const n = (seen.get(pluginId) ?? 0) + 1;
    seen.set(pluginId, n);
    const name = nameOfPlugin(pluginOf(pluginId), pluginId);
    names.set(id, n > 1 ? `${name} ${n}` : name);
  }
  return names;
}

/** Xếp lại theo `order` đang chờ Rust xác nhận; tập instance đã khác thì bỏ qua. */
export function inOrder(list: Instance[], order: string[] | null): Instance[] {
  if (!order || order.length !== list.length) return list;
  const next = order.map((id) => list.find((i) => i.id === id));
  return next.every((i) => i !== undefined) ? next : list;
}

/**
 * Thứ tự lớp (dưới → trên) sau khi đưa `active` tới chỗ của `over`. `null` khi không có
 * gì đổi.
 */
export function orderAfterMove(
  ids: string[],
  active: string,
  over: string,
): string[] | null {
  const from = ids.indexOf(active);
  const to = ids.indexOf(over);
  if (from < 0 || to < 0 || from === to) return null;
  const next = [...ids];
  next.splice(from, 1);
  next.splice(to, 0, active);
  return next;
}
