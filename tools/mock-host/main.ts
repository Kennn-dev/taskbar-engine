// Host giả: RuntimeManager, MessageRouter, HostRequests… là code thật của app; chỉ phần nói
// chuyện với Rust và Windows là giả. Điều khiển bằng script qua `window.mock`.
import { IframeChannel } from "../../src/overlay/adapters/IframeChannel";
import { WebAudioPlayer } from "../../src/overlay/adapters/WebAudioPlayer";
import { HostRequests } from "../../src/overlay/domain/HostRequests";
import type { HostBridge } from "../../src/overlay/domain/ports";
import { RuntimeManager } from "../../src/overlay/domain/RuntimeManager";
import { SoundBoard } from "../../src/overlay/domain/SoundBoard";
import { MessageRouter } from "../../src/overlay/MessageRouter";
import type { InstanceRegionsDto, OverlayState, ResolvedInstance } from "../../src/shared/bindings";
import { Simulator, type Knobs } from "./sim";

interface SettingDef {
  key: string;
  type: string;
  label: unknown;
  default?: unknown;
  min?: number;
  max?: number;
  step?: number;
  options?: { value: string; label: unknown }[];
}
interface Manifest {
  id: string;
  name: unknown;
  entry: string;
  layout: { default: "full" | "region"; allowed?: string[]; defaultRegion?: { from: number; to: number } };
  interactive?: boolean;
  signals?: string[];
  optionalSignals?: string[];
  capabilities?: string[];
  optionalCapabilities?: string[];
  settings?: SettingDef[];
}

const ACTIONS = ["media.control", "audio.play"];
const params = new URLSearchParams(location.search);
const $ = <T extends HTMLElement>(q: string) => document.querySelector<T>(q)!;
const text = (v: unknown): string =>
  typeof v === "string" ? v : ((v as { vi?: string; en?: string } | null)?.vi ?? (v as { en?: string })?.en ?? "");

const manifests = (await (await fetch("/mock-plugins.json")).json()) as Manifest[];

/** Núm chung của trang. */
const page = {
  height: Number(params.get("height") ?? 48),
  overflow: params.get("overflow") !== "0",
  paused: false,
  clicks: true,
  sound: true,
  layout: params.get("layout") as "full" | "region" | null,
};
const knobs: Knobs = {
  hourShift: 0,
  music: false,
  cpu: 0.2,
  memory: 0.5,
  brightness: 70,
  theme: "dark",
  mic: 0,
};

const logEl = document.createElement("pre");
logEl.id = "log";
function log(...parts: unknown[]): void {
  logEl.textContent += `${parts.map((p) => (typeof p === "string" ? p : JSON.stringify(p))).join(" ")}\n`;
  logEl.scrollTop = logEl.scrollHeight;
}

const problems: string[] = [];
for (const m of manifests) {
  const unknownAction = (m.capabilities ?? []).filter((c) => !ACTIONS.includes(c));
  if (unknownAction.length) problems.push(`${m.id}: capabilities lạ ${unknownAction.join(", ")}`);
  if (!m.interactive && [...(m.capabilities ?? []), ...(m.optionalCapabilities ?? [])].length) {
    problems.push(`${m.id}: có capabilities thì phải có "interactive": true`);
  }
}

// Kho lưu giữ qua lần tải lại trang, như app thật. `mock.clearStorage()` để xóa.
const STORE = "mock-storage";
const store = JSON.parse(localStorage.getItem(STORE) ?? "{}") as Record<string, unknown>;
const saveStore = () => localStorage.setItem(STORE, JSON.stringify(store));
const slot = (scope: string, id: string, key: string) =>
  `${scope}:${scope === "plugin" ? manager.get(id)?.instance.pluginId : id}:${key}`;

let regions: InstanceRegionsDto[] = [];
const requests: { name: unknown; args: unknown; ok: boolean; code?: string }[] = [];

const bridge: HostBridge = {
  storageGet: async (scope, id, key) => structuredClone(store[slot(scope, id, key)]),
  storageSet: async (scope, id, key, value) => {
    store[slot(scope, id, key)] = structuredClone(value);
    saveStore();
  },
  storageRemove: async (scope, id, key) => {
    delete store[slot(scope, id, key)];
    saveStore();
  },
  log: (id, level, args) => log(level === "error" ? `[LỖI ${id}]` : `[${id}]`, ...args),
  instanceFailed: (id, reason) => log(`[LỖI ${id}] bị gỡ: ${reason}`),
  pluginHung: async (id) => log(`[LỖI] ${id} bị treo`),
  mediaControl: async (action) => sim.media(action),
  setAudible: async () => {},
  reportSubscriptions: (names) => sim.subscribe(names),
  reportHitRegions: (r) => {
    regions = r;
    drawRegions();
  },
};

const stage = $("#stage");
const sounds = new SoundBoard(new WebAudioPlayer(), (on) => bridge.setAudible(on));
const manager: RuntimeManager = new RuntimeManager(
  stage,
  bridge,
  (f) => new IframeChannel(f),
  undefined,
  undefined,
  () => sounds.keepOnly((id) => manager.get(id)?.can("audio.play") ?? false),
);
const host = new HostRequests(bridge, sounds, (rt) => manager.recentlyTouched(rt));
const handle = host.handle.bind(host);
host.handle = async (rt, data) => {
  const r = await handle(rt, data);
  const { name, args } = (data ?? {}) as { name?: unknown; args?: { samples?: unknown } };
  // Mảng tiếng quá dài để ghi log.
  const shown = args && "samples" in args ? { ...args, samples: "…" } : args;
  requests.push({ name, args: shown, ok: r.ok, ...(r.ok ? {} : { code: r.code }) });
  log("request", { name, args: shown }, r);
  return r;
};
const router = new MessageRouter(manager, bridge, host);
const sim = new Simulator((name, payload) => manager.broadcastSignal(name, payload), knobs);

const settings: Record<string, {} | null>[] = manifests.map((m) =>
  Object.fromEntries(
    (m.settings ?? []).map((s) => [
      s.key,
      s.type === "image" && typeof s.default === "string" ? pluginUrl(manifests.indexOf(m), s.default) : (s.default ?? null),
    ]),
  ),
);

function pluginUrl(i: number, file: string): string {
  return `http://tdp${i}.localhost:${location.port}/p/${file}`;
}

function resolved(m: Manifest, i: number): ResolvedInstance {
  const kind = page.layout && (m.layout.allowed ?? [m.layout.default]).includes(page.layout) ? page.layout : m.layout.default;
  const r = m.layout.defaultRegion ?? { from: 0, to: 0.3 };
  const interactionEnabled = page.clicks && !!m.interactive;
  const actions = [...(m.capabilities ?? []), ...(m.optionalCapabilities ?? [])].filter((a) => ACTIONS.includes(a));
  return {
    id: `mock-${i}`,
    pluginId: m.id,
    entryUrl: pluginUrl(i, m.entry),
    signals: [...(m.signals ?? []), ...(m.optionalSignals ?? [])].filter((s) => sim.names.includes(s)),
    locale: params.get("lang") ?? "vi",
    layout: kind === "full" ? { kind, heightRatio: 1.5 } : { kind, ...r, heightRatio: 1.5 },
    opacity: 1,
    settings: settings[i]!,
    interactionEnabled,
    capabilities: interactionEnabled ? actions.filter((a) => a !== "audio.play" || page.sound) : [],
  };
}

function render(): void {
  const width = document.documentElement.clientWidth;
  const height = Math.round(page.height * 1.5);
  $("#bar").style.height = `${page.height}px`;
  stage.style.height = `${height}px`;
  document.body.dataset.theme = knobs.theme;
  const state: OverlayState = {
    visible: true,
    paused: page.paused,
    overflowAllowed: page.overflow,
    overlay: { width, height },
    taskbarTop: height - page.height,
    taskbarHeight: page.height,
    dpr: devicePixelRatio,
  };
  manager.apply({ id: "mock", instances: manifests.map(resolved) }, state);
}

function drawRegions(): void {
  stage.querySelectorAll(".region").forEach((e) => e.remove());
  for (const r of regions.flatMap((x) => x.rects)) {
    const e = document.createElement("div");
    e.className = "region";
    Object.assign(e.style, { left: `${r.x}px`, top: `${r.y}px`, width: `${r.w}px`, height: `${r.h}px` });
    stage.append(e);
  }
}

// Chuột: như InteractionTracker của app, chọn instance trên cùng có vùng chứa chuột, và giữ
// nguyên trong lúc đang bấm.
let captured: string | null = null;
let last = { x: 0, y: 0, at: 0 };
function pointer(x: number, y: number, buttons: number): void {
  const box = stage.getBoundingClientRect();
  x -= box.left;
  y -= box.top;
  const now = performance.now();
  const dt = Math.max(1, now - last.at) / 1000;
  manager.broadcastSignal("cursor", { x, y, vx: (x - last.x) / dt, vy: (y - last.y) / dt, inside: true });
  last = { x, y, at: now };
  if (buttons !== 0 && captured) return;
  const over = regions.filter((g) => g.rects.some((r) => x >= r.x && y >= r.y && x < r.x + r.w && y < r.y + r.h));
  const next = over.at(-1)?.instanceId ?? null;
  if (next !== captured) manager.setCaptureTarget((captured = next));
}
addEventListener("pointermove", (e) => pointer(e.clientX, e.clientY, e.buttons));
addEventListener("message", (ev) => {
  const p = ev.data as { mockPointer?: string; x: number; y: number; buttons: number } | null;
  if (p && typeof p.mockPointer === "string") {
    const f = manager.byWindow(ev.source)?.element?.getBoundingClientRect();
    if (f) pointer(p.x + f.left, p.y + f.top, p.buttons);
    return;
  }
  router.handle(ev);
});

// ---- Bảng điều khiển ----
function group(title: string): HTMLFieldSetElement {
  const f = document.createElement("fieldset");
  const l = document.createElement("legend");
  l.textContent = title;
  f.append(l);
  $("main").append(f);
  return f;
}
function row(to: HTMLElement, label: string, input: HTMLElement): void {
  const l = document.createElement("label");
  l.append(label, input);
  to.append(l);
}
function check(to: HTMLElement, label: string, on: boolean, set: (v: boolean) => void): void {
  const i = document.createElement("input");
  i.type = "checkbox";
  i.checked = on;
  i.onchange = () => set(i.checked);
  row(to, label, i);
}
function slide(to: HTMLElement, label: string, v: number, min: number, max: number, step: number, set: (v: number) => void): void {
  const i = document.createElement("input");
  i.type = "range";
  Object.assign(i, { min, max, step });
  i.valueAsNumber = v;
  i.oninput = () => set(i.valueAsNumber);
  row(to, label, i);
}
function button(to: HTMLElement, label: string, run: () => void): void {
  const b = document.createElement("button");
  b.textContent = label;
  b.onclick = run;
  to.append(b);
}

const host1 = group("Taskbar");
slide(host1, "Chiều cao taskbar", page.height, 30, 96, 1, (v) => ((page.height = v), render()));
check(host1, "Được vẽ tràn", page.overflow, (v) => ((page.overflow = v), render()));
check(host1, "Dừng (pause)", false, (v) => ((page.paused = v), render()));
check(host1, "Cho phép click", true, (v) => ((page.clicks = v), render()));
check(host1, "Cho phép tiếng", true, (v) => ((page.sound = v), render()));
check(host1, "Hiện vùng click", false, (v) => document.body.toggleAttribute("data-regions", v));

const sig = group("Tín hiệu");
const knob = (key: keyof Knobs, name: string) => (v: number | boolean) => {
  (knobs as unknown as Record<string, unknown>)[key] = v;
  sim.push(name);
};
slide(sig, "Lệch giờ", 0, -12, 12, 0.25, knob("hourShift", "time"));
check(sig, "Nhạc giả (audio)", false, knob("music", "audio"));
slide(sig, "CPU", knobs.cpu, 0, 1, 0.01, knob("cpu", "sys.load"));
slide(sig, "Bộ nhớ", knobs.memory, 0, 1, 0.01, knob("memory", "sys.load"));
slide(sig, "Độ sáng", knobs.brightness, 0, 100, 1, knob("brightness", "brightness"));
slide(sig, "Micro", 0, 0, 1, 0.01, knob("mic", "mic"));
check(sig, "Giao diện sáng", false, (v) => {
  knobs.theme = v ? "light" : "dark";
  sim.push("system");
  render();
});
check(sig, "Có app nhạc", true, (v) => sim.setPlayer(v));
for (const a of ["toggle", "previous", "next"] as const) button(sig, a, () => void sim.media(a));

manifests.forEach((m, i) => {
  const box = group(text(m.name));
  for (const s of m.settings ?? []) {
    const set = (v: {}) => {
      settings[i] = { ...settings[i], [s.key]: v };
      render();
    };
    const label = text(s.label) || s.key;
    if (s.type === "boolean") check(box, label, s.default === true, set);
    else if (s.type === "range") slide(box, label, Number(s.default), s.min!, s.max!, s.step!, set);
    else if (s.type === "select") {
      const e = document.createElement("select");
      for (const o of s.options ?? []) e.add(new Option(text(o.label), o.value));
      e.value = String(s.default);
      e.onchange = () => set(e.value);
      row(box, label, e);
    } else if (s.type !== "image") {
      const e = document.createElement(s.type === "textarea" ? "textarea" : "input");
      if (e instanceof HTMLInputElement) e.type = s.type === "number" || s.type === "color" ? s.type : "text";
      e.value = String(s.default ?? "");
      e.oninput = () => set(s.type === "number" ? Number(e.value) : e.value);
      row(box, label, e);
    }
  }
});
group("Nhật ký").append(logEl);
$("#problems").append(
  ...problems.map((p) => {
    const li = document.createElement("li");
    li.textContent = p;
    return li;
  }),
);

/** Cho script (Playwright, console). */
const mock = {
  page,
  knobs,
  sim,
  requests,
  problems,
  get log() {
    return logEl.textContent;
  },
  get state() {
    return manifests.map((_, i) => manager.get(`mock-${i}`)?.state);
  },
  /** Đổi núm rồi áp dụng, ví dụ `mock.set({ paused: true })`. */
  set(p: Partial<typeof page>) {
    Object.assign(page, p);
    render();
  },
  settings(i: number, patch: Record<string, {} | null>) {
    settings[i] = { ...settings[i], ...patch };
    render();
  },
  /** Gửi thẳng một tín hiệu với payload tùy ý. */
  signal: (name: string, payload: unknown) => manager.broadcastSignal(name, payload),
  clearStorage() {
    localStorage.removeItem(STORE);
    location.reload();
  },
};
declare global {
  interface Window {
    mock: typeof mock;
  }
}
window.mock = mock;
addEventListener("resize", render);
render();
