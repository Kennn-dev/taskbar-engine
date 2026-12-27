// Các thành phố chọn được trong cài đặt: khóa → tên, vĩ độ, kinh độ. Không dò vị trí của máy.
(function () {
  "use strict";
  const CITIES = {
    "ha-noi": ["Hà Nội", 21.03, 105.85],
    "ho-chi-minh": ["TP.HCM", 10.82, 106.63],
    "da-nang": ["Đà Nẵng", 16.07, 108.22],
    "hai-phong": ["Hải Phòng", 20.86, 106.68],
    "can-tho": ["Cần Thơ", 10.05, 105.75],
    "hue": ["Huế", 16.46, 107.59],
    "nha-trang": ["Nha Trang", 12.24, 109.19],
    "da-lat": ["Đà Lạt", 11.94, 108.44],
    "sa-pa": ["Sa Pa", 22.34, 103.84],
    "ha-long": ["Hạ Long", 20.95, 107.07],
    "vinh": ["Vinh", 18.68, 105.68],
    "phu-quoc": ["Phú Quốc", 10.22, 103.96],
    "bangkok": ["Bangkok", 13.75, 100.5],
    "singapore": ["Singapore", 1.35, 103.82],
    "tokyo": ["Tokyo", 35.68, 139.69],
    "sapporo": ["Sapporo", 43.06, 141.35],
    "seoul": ["Seoul", 37.57, 126.98],
    "taipei": ["Đài Bắc", 25.03, 121.57],
    "sydney": ["Sydney", -33.87, 151.21],
    "dubai": ["Dubai", 25.2, 55.27],
    "paris": ["Paris", 48.86, 2.35],
    "london": ["London", 51.51, -0.13],
    "berlin": ["Berlin", 52.52, 13.41],
    "reykjavik": ["Reykjavík", 64.15, -21.94],
    "new-york": ["New York", 40.71, -74.01],
    "los-angeles": ["Los Angeles", 34.05, -118.24],
    "sao-paulo": ["São Paulo", -23.55, -46.63],
    "cape-town": ["Cape Town", -33.92, 18.42],
  };

  /** "21.03, 105.85" → [vĩ độ, kinh độ], hoặc null. */
  function parseCoords(text) {
    const m = /^\s*(-?\d{1,2}(?:\.\d+)?)\s*[,; ]\s*(-?\d{1,3}(?:\.\d+)?)\s*$/.exec(String(text ?? ""));
    if (!m) return null;
    const [lat, lon] = [Number(m[1]), Number(m[2])];
    return Math.abs(lat) <= 90 && Math.abs(lon) <= 180 ? [lat, lon] : null;
  }

  /** Nơi đang chọn: { key, name, lat, lon }, hoặc null khi tọa độ gõ tay không hợp lệ. */
  function placeOf(settings) {
    if (settings.city === "custom") {
      const at = parseCoords(settings.coords);
      return at && { key: at.map((v) => v.toFixed(2)).join(","), name: "", lat: at[0], lon: at[1] };
    }
    const key = Object.hasOwn(CITIES, settings.city) ? settings.city : "ha-noi";
    const [name, lat, lon] = CITIES[key];
    return { key, name, lat, lon };
  }

  globalThis.IslandCities = { CITIES, parseCoords, placeOf };
})();
