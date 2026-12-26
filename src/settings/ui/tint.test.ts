import { expect, it } from "vitest";
import { tintOf } from "./tint";

const px = (...p: number[][]) => new Uint8ClampedArray(p.flat());

it("grey_and_transparent_icons_have_no_tint", () => {
  expect(tintOf(px([0, 0, 0, 255], [255, 255, 255, 255]))).toBeNull();
  expect(tintOf(px([255, 0, 0, 0]))).toBeNull();
});

it("tint_follows_the_colourful_part_and_is_dark_enough_for_white_text", () => {
  const tint = tintOf(px([90, 200, 255, 255], [255, 255, 255, 255]))!;
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(tint.slice(i, i + 2), 16));
  expect(b).toBeGreaterThan(r!);
  expect(0.2126 * r! + 0.7152 * g! + 0.0722 * b!).toBeLessThan(90);
});
