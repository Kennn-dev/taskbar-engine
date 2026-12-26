// @vitest-environment jsdom
// Đảo thời tiết: thành phố, đọc dữ liệu, cảnh theo giờ, nhịp gọi mạng, và cảnh vẽ được trong mọi thời tiết.
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import manifest from "../external/weather-island/manifest.json";

const HANOI = { key: "ha-noi", name: "Hà Nội", lat: 21.03, lon: 105.85 };
const at = (iso) => Date.parse(iso);
const answer = (current = {}, over = {}) => ({
  utc_offset_seconds: 25200,
  current: { temperature_2m: 24.3, is_day: 1, weather_code: 2, cloud_cover: 40, wind_speed_10m: 12, wind_direction_10m: 270, ...current },
  daily: { sunrise: ["2026-12-27T06:30"], sunset: ["2026-12-27T17:30"] },
  ...over,
});

let Cities, Weather, Feed, Island;
beforeAll(async () => {
  const ctx = new Proxy({}, { get: () => () => {}, set: () => true });
  HTMLCanvasElement.prototype.getContext = () => ctx;
  for (const f of ["cities", "weather", "feed", "poly", "island"]) await import(`../external/weather-island/${f}.js`);
  Cities = globalThis.IslandCities;
  Weather = globalThis.IslandWeather;
  Feed = globalThis.IslandFeed;
  Island = globalThis.WeatherIsland;
});

describe("cities", () => {
  it("offers exactly the cities it knows, plus typed coordinates", () => {
    const offered = manifest.settings.find((s) => s.key === "city").options.map((o) => o.value);
    expect(offered).toEqual([...Object.keys(Cities.CITIES), "custom"]);
  });
  it("reads typed coordinates and refuses nonsense", () => {
    expect(Cities.parseCoords(" 21.03, 105.85 ")).toEqual([21.03, 105.85]);
    expect(Cities.parseCoords("-33.9;18")).toEqual([-33.9, 18]);
    for (const bad of ["", "21", "95, 10", "10, 190", "a, b", "1,2,3", null]) expect(Cities.parseCoords(bad)).toBeNull();
    expect(Cities.placeOf({ city: "custom", coords: "x" })).toBeNull();
    expect(Cities.placeOf({ city: "toString" }).key).toBe("ha-noi");
  });
  it("only ever calls the declared domain, with nothing but the place", () => {
    const u = new URL(Weather.url(HANOI));
    expect(manifest.permissions.network).toEqual([u.host]);
    expect(u.searchParams.get("latitude")).toBe("21.03");
    expect([...u.searchParams.keys()].sort()).toEqual(["current", "daily", "forecast_days", "latitude", "longitude", "timezone"]);
  });
});

describe("weather", () => {
  it("refuses an answer without temperature or code, and survives missing extras", () => {
    for (const bad of [null, {}, { error: true, reason: "x" }, answer({ temperature_2m: null }), answer({ weather_code: "2" })]) expect(Weather.parse(bad)).toBeNull();
    const w = Weather.parse({ current: { temperature_2m: 5, weather_code: 0 } });
    expect(w).toMatchObject({ temp: 5, offset: 0, sunrise: null });
    expect(Weather.sceneOf(w, HANOI, at("2026-12-27T05:00Z")).up).toBe(0.3);
  });

  it("follows the city's own sun, not the PC's clock", () => {
    const w = Weather.parse(answer());
    const up = (iso) => Weather.sceneOf(w, HANOI, at(iso)).up;
    expect(up("2026-12-27T05:00Z")).toBeCloseTo(1, 1); // 12:00 ở Hà Nội
    expect(up("2026-12-26T23:30Z")).toBeCloseTo(0, 5); // mặt trời mọc
    expect(up("2026-12-27T17:00Z")).toBeLessThan(-0.9); // nửa đêm
    expect(up("2026-12-29T05:00Z")).toBeCloseTo(1, 1); // dữ liệu cũ hai ngày vẫn đúng giờ
    expect(Weather.sceneOf(w, HANOI, at("2026-12-27T05:00Z")).hour).toBeCloseTo(12);
  });

  it("handles a sunset after midnight and places where the sun does not move", () => {
    const late = Weather.parse(answer({}, { daily: { sunrise: ["2026-06-21T02:55"], sunset: ["2026-06-22T00:05"] }, utc_offset_seconds: 0 }));
    expect(Weather.sceneOf(late, HANOI, at("2026-06-21T23:30Z")).up).toBeGreaterThan(0);
    const polar = (is_day) => Weather.parse(answer({ is_day }, { daily: { sunrise: ["1970-01-01T00:00"], sunset: ["1970-01-01T00:00"] } }));
    expect(Weather.sceneOf(polar(1), HANOI, 0).up).toBeGreaterThan(0);
    expect(Weather.sceneOf(polar(0), HANOI, 0).up).toBeLessThan(0);
  });

  it("maps weather codes to what is seen", () => {
    expect(Weather.kindOf(0)).toEqual({ rain: 0, snow: 0, fog: 0, storm: false });
    expect(Weather.kindOf(48).fog).toBe(1);
    expect(Weather.kindOf(65).rain).toBeGreaterThan(Weather.kindOf(61).rain);
    expect(Weather.kindOf(75).snow).toBe(1);
    expect(Weather.kindOf(77).snow).toBeGreaterThan(0);
    expect(Weather.kindOf(86).snow).toBe(1);
    expect(Weather.kindOf(99).storm).toBe(true);
    for (let c = 0; c < 100; c++) for (const v of Object.values(Weather.kindOf(c))) expect(v).not.toBeNaN();
  });

  it("blows the way the wind blows, and forcing the sky keeps the real temperature", () => {
    const now = at("2026-12-27T05:00Z");
    expect(Weather.sceneOf(Weather.parse(answer()), HANOI, now).blow).toBe(1);
    expect(Weather.sceneOf(Weather.parse(answer({ wind_direction_10m: 90 })), HANOI, now).blow).toBe(-1);
    const s = Weather.sceneOf(Weather.parse(answer()), HANOI, now, { sky: "snow", hour: "night" });
    expect(s).toMatchObject({ temp: 24.3, white: 1 });
    expect(s.up).toBeLessThan(0);
  });

  it("writes the temperature", () => {
    expect(Weather.label(24.4, "c")).toBe("24°");
    expect(Weather.label(-0.3, "c")).toBe("0°");
    expect(Weather.label(-7.6, "c")).toBe("−8°");
    expect(Weather.label(24.4, "f")).toBe("76°");
    expect(Weather.label(null, "c")).toBe("—°");
  });
});

describe("feed", () => {
  let calls, store, reply, feed;
  const MIN = 60_000;
  const make = () => {
    feed = Feed.createFeed({
      load: (url, signal) => (calls.push({ url, signal }), reply()),
      read: async () => store,
      write: (v) => (store = structuredClone(v)),
      onChange: () => {},
    });
    feed.setPlace(HANOI);
  };
  beforeEach(() => {
    vi.useFakeTimers();
    calls = [];
    store = undefined;
    reply = async () => answer();
    make();
  });
  afterEach(() => {
    feed.stop();
    expect(vi.getTimerCount()).toBe(0);
    vi.useRealTimers();
  });

  it("asks once every 15 minutes, and not again after a restart in between", async () => {
    await feed.start();
    expect(feed.data.temp).toBe(24.3);
    await vi.advanceTimersByTimeAsync(31 * MIN);
    expect(calls).toHaveLength(3);
    feed.stop();
    make();
    await feed.start();
    expect(calls).toHaveLength(3);
    expect(feed.data.temp).toBe(24.3);
  });

  it("retries less and less often, keeps the last reading for six hours, then admits it knows nothing", async () => {
    await feed.start();
    reply = async () => Promise.reject(new Error("offline"));
    await vi.advanceTimersByTimeAsync(5 * 60 * MIN);
    expect(feed.data.temp).toBe(24.3);
    expect(calls.length).toBeLessThan(30);
    await vi.advanceTimersByTimeAsync(2 * 60 * MIN);
    expect(feed.data).toBeNull();
    reply = async () => answer({ temperature_2m: 9 });
    await vi.advanceTimersByTimeAsync(16 * MIN);
    expect(feed.data.temp).toBe(9);
  });

  it("drops an answer for a city that is no longer chosen", async () => {
    let release;
    reply = () => new Promise((r) => (release = r));
    const first = feed.start();
    await vi.advanceTimersByTimeAsync(0);
    const old = release;
    reply = async () => answer({ temperature_2m: -3 });
    feed.setPlace({ ...HANOI, key: "sapporo", lat: 43.06 });
    expect(calls[0].signal.aborted).toBe(true);
    expect(feed.data).toBeNull();
    await vi.advanceTimersByTimeAsync(10);
    old(answer());
    await first;
    expect(feed.data.temp).toBe(-3);
    expect(store.key).toBe("sapporo");
  });

  it("does nothing while stopped, and gives up on a server that never answers", async () => {
    await feed.start();
    feed.stop();
    await vi.advanceTimersByTimeAsync(60 * MIN);
    expect(calls).toHaveLength(1);
    reply = () => new Promise((_, no) => calls.at(-1).signal.addEventListener("abort", () => no(new Error("aborted"))));
    const p = feed.resume();
    await vi.advanceTimersByTimeAsync(16_000);
    await p;
    expect(calls).toHaveLength(2);
    expect(vi.getTimerCount()).toBe(1);
  });

  it("ignores a broken or foreign saved copy", async () => {
    for (const bad of ["x", { key: "ha-noi" }, { key: "ha-noi", at: Date.now(), w: {} }, { key: "paris", at: Date.now(), w: { temp: 1 } }, { key: "ha-noi", at: Date.now() + 1e9, w: { temp: 1 } }]) {
      feed.stop();
      store = bad;
      make();
      await feed.start();
      expect(feed.data.temp).toBe(24.3);
    }
  });
});

describe("island", () => {
  const scene = (sky, hour = "noon") => Weather.sceneOf(Weather.parse(answer()), HANOI, at("2026-12-27T05:00Z"), { sky, hour });
  const ctx = new Proxy({}, { get: () => () => {}, set: () => true });
  const live = (s, seconds, island = Island.createIsland(() => 0.5)) => {
    island.layout(230, 32, 1);
    island.setScene(s);
    let n = 0;
    for (let t = 0; t < seconds; t += 0.05) {
      island.step(0.05);
      n = island.draw(ctx, "24°");
    }
    return { island, n };
  };

  it("draws every kind of weather at every hour with a modest number of triangles", () => {
    for (const sky of ["real", "clear", "cloudy", "rain", "storm", "snow", "fog"]) {
      for (const hour of ["dawn", "noon", "dusk", "night"]) {
        const { n } = live(scene(sky, hour), 1);
        expect(n).toBeGreaterThan(100);
        expect(n).toBeLessThan(700);
      }
    }
  });

  it("sends the keeper home at night and in a storm, and back to the shore when it clears", () => {
    const { island } = live(scene("clear"), 1);
    const shore = island.man.x;
    live(scene("storm"), 8, island);
    expect(island.man.x).toBeLessThan(shore - 5);
    expect(island.man.out).toBe(0);
    live(scene("clear"), 8, island);
    expect(island.man.x).toBeCloseTo(shore, 0);
    expect(island.man.out).toBe(1);
    live(scene("clear", "night"), 1, island);
    expect(live(scene("clear", "night"), 8, island).island.man.out).toBe(0);
  });

  it("keeps snowflakes few and only while it snows", () => {
    const { island } = live(scene("snow"), 1);
    expect(island.flakes).toBeGreaterThan(0);
    expect(island.flakes).toBeLessThanOrEqual(20);
    live(scene("clear"), 1, island);
    expect(island.flakes).toBe(0);
  });

  it("survives a very narrow and a very wide place", () => {
    const { island } = live(scene("rain"), 0.2);
    for (const w of [1, 40, 1900]) {
      island.layout(w, 48, 1.5);
      island.step(0.05);
      expect(() => island.draw(ctx, "")).not.toThrow();
    }
  });
});
