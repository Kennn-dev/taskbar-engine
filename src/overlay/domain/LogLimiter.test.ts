import { expect, it } from "vitest";
import { LogLimiter, LOG_CHARS_PER_SECOND, LOG_LINES_PER_SECOND } from "./LogLimiter";

const x = () => "x";

it("limits_each_instance_and_reports_dropped_lines", () => {
  let now = 0;
  const l = new LogLimiter(() => now);
  for (let i = 0; i < LOG_LINES_PER_SECOND; i++) {
    expect(l.take("a", x)).toEqual({ text: "x", dropped: 0 });
  }
  expect(l.take("a", x).text).toBeNull();
  expect(l.take("a", x).text).toBeNull();
  // Plugin khác không bị ảnh hưởng.
  expect(l.take("b", x).text).toBe("x");
  now = 1000;
  expect(l.take("a", x)).toEqual({ text: "x", dropped: 2 });
  expect(l.take("a", x)).toEqual({ text: "x", dropped: 0 });
});

it("limits_characters_too", () => {
  const l = new LogLimiter(() => 0);
  const long = () => "y".repeat(LOG_CHARS_PER_SECOND / 4);
  const passed = Array.from({ length: 10 }, () => l.take("a", long)).filter((r) => r.text);
  expect(passed.length).toBe(4);
});
