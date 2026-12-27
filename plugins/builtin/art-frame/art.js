// Đọc file ảnh thành các khung hình. Ảnh động (GIF, WebP, APNG, AVIF) đọc bằng `ImageDecoder`
// của trình duyệt để đổi được tốc độ và dừng hẳn khi host báo `pause`.
(function () {
  "use strict";
  const { frameMs } = globalThis.ArtStage;
  /** Cao hơn mức này thì thu nhỏ khi đọc: taskbar không bao giờ cần to hơn. */
  const MAX_H = 384;
  const MAX_W = 4096;
  /** Tổng bộ nhớ cho mọi khung của một ảnh, và số khung nhiều nhất. */
  const MAX_BYTES = 96 * 1024 * 1024;
  const MAX_FRAMES = 1000;

  const TYPES = {
    png: "image/png", gif: "image/gif", webp: "image/webp", avif: "image/avif",
    jpg: "image/jpeg", jpeg: "image/jpeg", bmp: "image/bmp",
  };

  /** Thu nhỏ bao nhiêu để `count` khung `w`×`h` nằm trong giới hạn. */
  function shrink(w, h, count) {
    return Math.min(1, MAX_H / h, MAX_W / w, Math.sqrt(MAX_BYTES / (w * h * 4 * count)));
  }

  function toCanvas(source, w, h, k) {
    const c = document.createElement("canvas");
    c.width = Math.max(1, Math.round(w * k));
    c.height = Math.max(1, Math.round(h * k));
    const g = c.getContext("2d");
    g.imageSmoothingQuality = "high";
    g.drawImage(source, 0, 0, c.width, c.height);
    return c;
  }

  async function readAnimation(data, type, alive) {
    const D = globalThis.ImageDecoder;
    if (!D || !(await D.isTypeSupported(type))) return null;
    const dec = new D({ data, type });
    try {
      await dec.tracks.ready;
      // Có file chỉ biết đủ số khung sau khi đọc hết.
      await dec.completed;
      const count = Math.min(MAX_FRAMES, dec.tracks.selectedTrack?.frameCount ?? 1);
      if (count < 2) return null;
      const frames = [];
      const durations = [];
      for (let i = 0; i < count && alive(); i++) {
        const { image } = await dec.decode({ frameIndex: i });
        const { displayWidth: w, displayHeight: h } = image;
        frames.push(toCanvas(image, w, h, shrink(w, h, count)));
        durations.push(frameMs((image.duration ?? 0) / 1000));
        image.close();
      }
      return { frames, durations };
    } finally {
      dec.close();
    }
  }

  /**
   * `{ frames, durations }`; ảnh tĩnh thì một khung, `durations` rỗng và kèm cỡ gốc.
   * `alive()` trả `false` khi người dùng đã đổi sang ảnh khác.
   */
  async function load(url, alive) {
    const res = await fetch(url);
    if (!res.ok) throw new Error(`không đọc được ảnh (${res.status})`);
    const data = await res.arrayBuffer();
    const ext = /\.([a-z0-9]+)(?:[?#]|$)/i.exec(url)?.[1]?.toLowerCase() ?? "";
    const type = TYPES[ext] ?? res.headers.get("content-type") ?? "image/png";
    const moving = await readAnimation(data.slice(0), type, alive).catch((e) => {
      // Vẫn thử hiện như ảnh tĩnh.
      console.warn("không đọc được ảnh động", e);
      return null;
    });
    if (moving) return moving;
    const still = await createImageBitmap(new Blob([data], { type }));
    const { width: w, height: h } = still;
    const canvas = toCanvas(still, w, h, shrink(w, h, 1));
    still.close();
    return { frames: [canvas], durations: [], width: w, height: h };
  }

  globalThis.ArtFile = { load, shrink };
})();
