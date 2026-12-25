// Luật "plugin tách khỏi engine" (ADR 0009) trong check-architecture.mjs: bắt đúng, không báo nhầm.
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import {
  engineNamesPlugin,
  pluginReachesOut,
  shippedPluginNames,
} from "../../.claude/skills/architecture-guard/scripts/check-architecture.mjs";

const names = ["cute-cat", "builtin.cute-cat"];

describe("engine-knows-no-plugin", () => {
  it.each([
    `if id == "builtin.cute-cat" {`,
    `id.ends_with("cute-cat")`,
    `dir.join("builtin").join("cute-cat")`,
    `import { x } from "../../plugins/builtin/other/brain.js";`,
  ])("catches %s", (line) => expect(engineNamesPlugin(line, names)).toBe(true));

  it.each([
    `dir.join("../plugins/builtin")`,
    `"builtin.json"`,
    `raw("builtin.a", "1.0.0")`,
    `let not_cute-cats = 1;`,
    `import { PluginsTab } from "./features/plugins/PluginsTab";`,
  ])("allows %s", (line) => expect(engineNamesPlugin(line, names)).toBe(false));

  it("reads the real plugin names from disk", () => {
    const found = shippedPluginNames();
    expect(found.length).toBeGreaterThan(0);
    expect(found.some((n) => n.startsWith("builtin."))).toBe(true);
  });
});

describe("plugin-standalone", () => {
  it.each([
    [`import "/src/x.js";`, ".js"],
    [`const m = await import("/src/x.js");`, ".js"],
    [`import "https://example.com/x.js";`, ".js"],
    [`import { a } from "../../../src/shared/a.js";`, ".js"],
    [`import React from "react";`, ".js"],
    [`import { invoke } from "@tauri-apps/api/core";`, ".js"],
    [`<script src="/src/x.js"></script>`, ".html"],
    [`<script src=//cdn.example.com/x.js></script>`, ".html"],
    [`<link href="../shared.css">`, ".html"],
    [`background: url(https://example.com/a.png)`, ".css"],
  ])("catches %s", (line, ext) => expect(pluginReachesOut(line, ext)).not.toBeNull());

  it.each([
    [`<script src="main.js"></script>`, ".html"],
    [`import { a } from "./brain.js";`, ".js"],
    [`const s = "Array from 'x'";`, ".js"],
    [`foo(); // xem ../README`, ".js"],
    [`img.src = "data:image/png;base64,xx";`, ".js"],
    [`background: url(img/a.png)`, ".css"],
  ])("allows %s", (line, ext) => expect(pluginReachesOut(line, ext)).toBeNull());
});

it("keeps third-party plugins out of the app bundle, under an id of their own", () => {
  const names = shippedPluginNames(resolve("plugins/external"));
  expect(names).toContain("virtual-pet");
  expect(names.filter((n) => n.startsWith("builtin."))).toEqual([]);
  expect(shippedPluginNames().filter((n) => names.includes(n))).toEqual([]);
  expect(engineNamesPlugin('import "../plugins/external/x/main.js"', [])).toBe(true);
});
