// @vitest-environment jsdom
import { beforeEach, expect, it } from "vitest";
import { RuntimeManager } from "./RuntimeManager";
import { FakeBridge, FakeChannel, instance, state } from "./testkit";

let stage: HTMLElement;
let manager: RuntimeManager;
const box = () => stage.querySelector<HTMLElement>("[data-highlight]");
const region = (from: number, to: number) =>
  instance("a", { layout: { kind: "region", from, to, heightRatio: 1 } });

beforeEach(() => {
  document.body.innerHTML = "";
  stage = document.createElement("div");
  document.body.append(stage);
  manager = new RuntimeManager(
    stage,
    new FakeBridge(),
    () => new FakeChannel(),
    () => {},
  );
});

it("draws_dashed_box_around_edited_instance", () => {
  manager.apply({ id: "s", instances: [region(0.2, 0.5), instance("b")] }, state());
  expect(box()).toBeNull();
  manager.setHighlight("a");
  const g = manager.get("a")!.geometry;
  expect(box()!.style.left).toBe(`${g.left}px`);
  expect(box()!.style.width).toBe(`${g.width}px`);
  expect(box()!.style.height).toBe(`${g.height}px`);
  expect(box()!.style.border).toContain("dashed");
  // Không chặn chuột, và nằm trên mọi instance.
  expect(box()!.style.pointerEvents).toBe("none");
  expect(Number(box()!.style.zIndex)).toBeGreaterThan(manager.get("b")!.zIndex);
  manager.setHighlight(null);
  expect(box()).toBeNull();
});

it("forget_plugin_rebuilds_only_its_frames", () => {
  const scene = {
    id: "s",
    instances: [instance("a", { pluginId: "p.one" }), instance("b", { pluginId: "p.two" })],
  };
  manager.apply(scene, state());
  const [a, b] = [manager.get("a"), manager.get("b")];
  manager.forgetPlugin("p.one");
  expect(manager.get("a")).toBeUndefined();
  expect(stage.querySelectorAll("iframe").length).toBe(1);
  manager.apply(scene, state());
  expect(manager.get("a")).not.toBe(a);
  expect(manager.get("b")).toBe(b);
});

it("box_follows_layout_and_disappears_with_instance", () => {
  manager.apply({ id: "s", instances: [region(0.2, 0.5)] }, state());
  manager.setHighlight("a");
  manager.apply({ id: "s", instances: [region(0.4, 0.5)] }, state());
  expect(box()!.style.left).toBe(`${manager.get("a")!.geometry.left}px`);
  manager.apply({ id: "s", instances: [] }, state());
  expect(box()).toBeNull();
  // Bật lại instance đang sửa thì viền quay lại.
  manager.apply({ id: "s", instances: [region(0.4, 0.5)] }, state());
  expect(box()).not.toBeNull();
});
