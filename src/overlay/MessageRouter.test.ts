// @vitest-environment jsdom
import { beforeEach, describe, expect, it } from "vitest";
import { MessageRouter } from "./MessageRouter";
import { HostRequests } from "./domain/HostRequests";
import { RuntimeManager } from "./domain/RuntimeManager";
import { SoundBoard } from "./domain/SoundBoard";
import { FakeBridge, FakeChannel, FakePlayer, instance, state } from "./domain/testkit";

let bridge: FakeBridge;
let manager: RuntimeManager;
let router: MessageRouter;
let channels: Map<string, FakeChannel>;
let container: HTMLElement;

function event(source: MessageEventSource | null, data: unknown, origin = "null") {
  return { source, data, origin } as MessageEvent;
}

const flush = () => new Promise((r) => setTimeout(r, 0));

beforeEach(() => {
  container = document.createElement("div");
  bridge = new FakeBridge();
  channels = new Map();
  manager = new RuntimeManager(container, bridge, (iframe) => {
    const c = new FakeChannel();
    channels.set(iframe.dataset.instanceId!, c);
    return c;
  });
  manager.apply(
    {
      id: "s",
      instances: [
        instance("a"),
        instance("b", { pluginId: "nhat.rain", entryUrl: "http://tdp1.localhost/p/index.html" }),
      ],
    },
    state(),
  );
  for (const f of container.querySelectorAll("iframe")) f.dispatchEvent(new Event("load"));
  const sounds = new SoundBoard(new FakePlayer(), (on) => bridge.setAudible(on));
  const requests = new HostRequests(bridge, sounds, (rt) => manager.recentlyTouched(rt));
  router = new MessageRouter(manager, bridge, requests);
});

describe("MessageRouter", () => {
  it("ignores_unknown_source", () => {
    router.handle(event({} as MessageEventSource, { td: 1, kind: "ready" }));
    router.handle(event(null, { td: 1, kind: "ready" }));
    expect(manager.get("a")!.state).toBe("loading");
  });

  it("routes_by_window_not_origin", () => {
    // Iframe sandbox luôn có origin "null"; phân biệt theo contentWindow (ADR 0007).
    router.handle(event(channels.get("b")!.win, { td: 1, kind: "ready" }, "null"));
    expect(manager.get("b")!.state).toBe("ready");
    expect(manager.get("a")!.state).toBe("loading");
  });

  it("request_gets_exactly_one_result_with_its_id", async () => {
    const a = channels.get("a")!;
    router.handle(event(a.win, { td: 1, kind: "ready" }));
    router.handle(event(a.win, { td: 1, kind: "request", id: "r1", data: { name: "lamp.blink" } }));
    // Không có `id` thì không biết trả lời ai.
    router.handle(event(a.win, { td: 1, kind: "request", data: { name: "lamp.blink" } }));
    await flush();
    const results = a.sent.filter((m) => m.kind === "result");
    expect(results).toHaveLength(1);
    expect(results[0]).toMatchObject({ id: "r1", data: { ok: false, code: "unsupported" } });
  });

  it("ignores_malformed", () => {
    const w = channels.get("a")!.win;
    for (const bad of [
      null,
      "ready",
      { kind: "ready" },
      { td: 2, kind: "ready" },
      { td: 1 },
      { td: 1, kind: 5 },
      { td: 1, kind: "ready", id: 3 },
    ]) {
      router.handle(event(w, bad));
    }
    expect(manager.get("a")!.state).toBe("loading");
  });

  it("ready_transitions_runtime", () => {
    router.handle(event(channels.get("a")!.win, { td: 1, kind: "ready" }));
    expect(manager.get("a")!.state).toBe("ready");
    // `ready` lần hai (plugin lỗi) không làm hỏng router.
    expect(() =>
      router.handle(event(channels.get("a")!.win, { td: 1, kind: "ready" })),
    ).not.toThrow();
  });

  it("storage_roundtrip_same_id", async () => {
    const w = channels.get("a")!.win;
    router.handle(event(w, { td: 1, kind: "ready" }));
    router.handle(event(w, { td: 1, kind: "storageSet", id: "k1", data: { key: "n", value: 7 } }));
    await flush();
    router.handle(event(w, { td: 1, kind: "storageGet", id: "k2", data: { key: "n" } }));
    await flush();
    const results = channels.get("a")!.sent.filter((m) => m.kind === "storageResult");
    expect(results).toEqual([
      { td: 1, kind: "storageResult", id: "k1", data: { ok: true } },
      { td: 1, kind: "storageResult", id: "k2", data: { ok: true, value: 7 } },
    ]);
    expect(bridge.store.get("instance:a/n")).toBe(7);
    // Yêu cầu thiếu id hoặc key thì bỏ qua.
    router.handle(event(w, { td: 1, kind: "storageGet", data: { key: "n" } }));
    router.handle(event(w, { td: 1, kind: "storageGet", id: "k3", data: {} }));
    await flush();
    expect(channels.get("a")!.sent.filter((m) => m.kind === "storageResult")).toHaveLength(2);
  });

  it("storage_scope_forwarded_and_echoed", async () => {
    const w = channels.get("a")!.win;
    const ask = (kind: string, id: string, data: object) => router.handle(event(w, { td: 1, kind, id, data }));
    ask("storageSet", "p1", { key: "pet", value: 5, scope: "plugin" });
    ask("storageGet", "p2", { key: "pet", scope: "plugin" });
    ask("storageGet", "p3", { key: "pet", scope: "instance" });
    ask("storageRemove", "p4", { key: "pet", scope: "plugin" });
    ask("storageGet", "p5", { key: "pet", scope: "plugin" });
    await flush();
    const results = channels.get("a")!.sent.filter((m) => m.kind === "storageResult");
    expect(results.map((m) => [m.id, m.data])).toEqual([
      ["p1", { ok: true, scope: "plugin" }],
      ["p2", { ok: true, value: 5, scope: "plugin" }],
      ["p3", { ok: true, value: undefined, scope: "instance" }],
      ["p4", { ok: true, scope: "plugin" }],
      ["p5", { ok: true, value: undefined, scope: "plugin" }],
    ]);
  });

  it("storage_unknown_scope_rejected_without_touching_data", async () => {
    const w = channels.get("a")!.win;
    for (const scope of ["global", 1, null, { a: 1 }]) {
      router.handle(event(w, { td: 1, kind: "storageSet", id: "x", data: { key: "n", value: 1, scope } }));
    }
    await flush();
    const results = channels.get("a")!.sent.filter((m) => m.kind === "storageResult");
    expect(results).toHaveLength(4);
    for (const r of results) {
      expect(r.data).toMatchObject({ ok: false, error: expect.stringContaining("InvalidValue") });
      expect(r.data).not.toHaveProperty("scope");
    }
    expect(bridge.store.size).toBe(0);
  });

  it("log_error_forwarded", () => {
    const w = channels.get("b")!.win;
    router.handle(event(w, { td: 1, kind: "log", data: ["xin chào", 1] }));
    router.handle(event(w, { td: 1, kind: "error", data: { message: "boom" } }));
    expect(bridge.logs).toEqual([
      ["b", "info", ["xin chào", 1]],
      ["b", "error", [{ message: "boom" }]],
    ]);
  });

  it("hit_regions_forwarded", () => {
    const w = channels.get("a")!.win;
    router.handle(event(w, { td: 1, kind: "hitRegions", data: [{ x: 1, y: 2, w: 3, h: 4 }] }));
    const a = manager.get("a")!;
    manager.ready(a);
    a.setInteraction(true);
    expect(a.hitRegions()?.rects).toEqual([{ x: 1, y: 2, w: 3, h: 4 }]);
  });
});
