// Giao thức tin nhắn host ↔ plugin (plugin-api-spec mục 9). Dùng chung cho overlay và test.

export type TdMessage = { td: 1; kind: string; id?: string; data?: unknown };

/** Tin plugin gửi host. Kind lạ vẫn hợp lệ về định dạng; router tự bỏ qua. */
export const PLUGIN_KINDS = [
  "ready",
  "pong",
  "storageGet",
  "storageSet",
  "storageRemove",
  "log",
  "error",
  "hitRegions",
] as const;

/** Tin host gửi plugin. */
export const HOST_KINDS = [
  "init",
  "settingsChanged",
  "resize",
  "pause",
  "resume",
  "destroy",
  "signal",
  "ping",
  "storageResult",
  "interactionChanged",
] as const;

/** Đúng dạng `{ td: 1, kind: string, id?: string }`. Mọi thứ khác bị bỏ qua. */
export function isTdMessage(v: unknown): v is TdMessage {
  if (typeof v !== "object" || v === null) return false;
  const m = v as Record<string, unknown>;
  return (
    m.td === 1 &&
    typeof m.kind === "string" &&
    m.kind.length > 0 &&
    (m.id === undefined || typeof m.id === "string")
  );
}

export function msg(kind: string, data?: unknown, id?: string): TdMessage {
  const m: TdMessage = { td: 1, kind };
  if (id !== undefined) m.id = id;
  if (data !== undefined) m.data = data;
  return m;
}
