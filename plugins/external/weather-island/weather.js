// Từ dữ liệu thời tiết và giờ của thành phố ra "cảnh" cần vẽ. Thuần tính toán, không gọi mạng.
(function () {
  "use strict";
  const DAY = 86_400_000;
  const HOST = "https://api.open-meteo.com/v1/forecast";

  function url(place) {
    const q = new URLSearchParams({
      latitude: place.lat.toFixed(2),
      longitude: place.lon.toFixed(2),
      current: "temperature_2m,is_day,weather_code,cloud_cover,wind_speed_10m,wind_direction_10m",
      daily: "sunrise,sunset",
      timezone: "auto",
      forecast_days: "1",
    });
    return `${HOST}?${q}`;
  }

  const num = (v) => (typeof v === "number" && Number.isFinite(v) ? v : null);
  const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
  /** Giờ địa phương dạng ISO không múi giờ → mili giây "như thể UTC". */
  const local = (iso) => (typeof iso === "string" ? num(Date.parse(`${iso.slice(0, 16)}Z`)) : null);

  /** Trả lời của máy chủ → bản gọn để dùng và để lưu; thiếu thứ cốt lõi thì null. */
  function parse(json) {
    const c = json?.current;
    const temp = num(c?.temperature_2m);
    const code = num(c?.weather_code);
    if (temp === null || code === null) return null;
    return {
      temp,
      code,
      cloud: clamp((num(c.cloud_cover) ?? 30) / 100),
      wind: Math.max(0, num(c.wind_speed_10m) ?? 8),
      from: num(c.wind_direction_10m) ?? 270,
      isDay: c.is_day !== 0,
      offset: num(json.utc_offset_seconds) ?? 0,
      sunrise: local(json.daily?.sunrise?.[0]),
      sunset: local(json.daily?.sunset?.[0]),
    };
  }

  /** Mã thời tiết WMO → mưa, tuyết, sương (0–1), giông. */
  function kindOf(code) {
    const k = { rain: 0, snow: 0, fog: 0, storm: false };
    if (code === 45 || code === 48) k.fog = 1;
    else if (code >= 51 && code <= 57) k.rain = 0.3;
    else if (code >= 61 && code <= 67) k.rain = [0.45, 0.7, 1][Math.min(2, (code - 61) >> 1)];
    else if (code >= 71 && code <= 77) k.snow = [0.45, 0.7, 1, 0.4][Math.min(3, (code - 71) >> 1)];
    else if (code >= 80 && code <= 82) k.rain = [0.5, 0.75, 1][code - 80];
    else if (code === 85 || code === 86) k.snow = code === 85 ? 0.6 : 1;
    else if (code >= 95) {
      k.rain = 0.9;
      k.storm = true;
    }
    return k;
  }

  /** Ép thời tiết (cài đặt "Thời tiết"): chỉ đổi thứ nhìn thấy, không đổi số nhiệt độ. */
  const FORCED = {
    clear: { code: 0, cloud: 0.1 },
    cloudy: { code: 3, cloud: 0.9 },
    rain: { code: 63, cloud: 0.95 },
    storm: { code: 95, cloud: 1, wind: 45 },
    snow: { code: 73, cloud: 0.85 },
    fog: { code: 45, cloud: 0.6, wind: 4 },
  };
  /** Ép giờ: phút trong ngày, tính theo mặt trời mọc 6:00, lặn 18:00. */
  const HOURS = { dawn: 6.4, noon: 11, dusk: 17.5, night: 22.5 };

  /** Mặt trời đang ở đâu: up 1 = đỉnh, 0 = chân trời, âm = đêm; path 0 → 1 đi từ trái qua phải. */
  function sunAt(ms, sunrise, sunset) {
    const len = sunset - sunrise;
    const t = (((ms - sunrise) % DAY) + DAY) % DAY;
    if (t <= len) return { up: Math.sin((Math.PI * t) / len), path: t / len };
    const n = (t - len) / (DAY - len);
    return { up: -Math.sin(Math.PI * n), path: n };
  }

  /** Tuần trăng: 0 = trăng mới, 0,5 = trăng tròn. */
  function moonPhase(ms) {
    const month = 29.530588 * DAY;
    return (((ms - Date.UTC(2000, 0, 6, 18, 14)) % month) + month) % month / month;
  }

  /** `w` null: chưa có dữ liệu, vẽ trời quang theo giờ ước từ kinh độ. */
  function sceneOf(w, place, now, { sky = "real", hour = "real" } = {}) {
    const seen = {
      temp: null, code: 1, cloud: 0.3, wind: 8, from: 270, isDay: true, sunrise: null, sunset: null,
      offset: Math.round((place?.lon ?? 105) / 15) * 3600,
      ...w,
      ...(Object.hasOwn(FORCED, sky) ? FORCED[sky] : {}),
    };
    let ms = now + seen.offset * 1000;
    let { sunrise, sunset } = seen;
    const known = sunrise !== null && sunset !== null && sunset > sunrise && sunset - sunrise < DAY;
    if (Object.hasOwn(HOURS, hour) || (!known && !w)) {
      if (Object.hasOwn(HOURS, hour)) ms = Math.floor(ms / DAY) * DAY + HOURS[hour] * 3_600_000;
      sunrise = 6 * 3_600_000;
      sunset = 18 * 3_600_000;
    } else if (!known) {
      sunrise = null;
    }
    // Vùng cực: mặt trời không mọc hoặc không lặn, chỉ biết đang sáng hay tối.
    const sun = sunrise === null ? (seen.isDay ? { up: 0.3, path: 0.5 } : { up: -0.6, path: 0.5 }) : sunAt(ms, sunrise, sunset);
    const kind = kindOf(seen.code);
    const temp = seen.temp;
    return {
      ...kind,
      ...sun,
      temp,
      hour: (((ms % DAY) + DAY) % DAY) / 3_600_000,
      cloud: seen.cloud,
      wind: clamp(seen.wind / 50),
      // Gió tây (270°) thổi từ trái sang phải.
      blow: Math.sin((seen.from * Math.PI) / 180) > 0 ? -1 : 1,
      white: kind.snow > 0 ? 1 : temp !== null && temp <= 0 ? 0.6 : temp !== null && temp < 6 ? 0.25 : 0,
      palms: Math.abs(place?.lat ?? 21) < 24,
      moon: moonPhase(now),
    };
  }

  function label(temp, unit) {
    if (temp === null) return "—°";
    const v = Math.round(unit === "f" ? temp * 1.8 + 32 : temp);
    return `${Object.is(v, -0) ? 0 : v}°`.replace("-", "−");
  }

  globalThis.IslandWeather = { url, parse, kindOf, sceneOf, label, moonPhase };
})();
