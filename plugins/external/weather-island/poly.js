// Bộ dựng hình 3D tí hon: khối tam giác, tô phẳng theo nguồn sáng, vẽ từ xa tới gần lên canvas 2D.
(function () {
  "use strict";
  const rgb = (hex) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
  const mix = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
  const css = (c) => `rgb(${c[0] | 0},${c[1] | 0},${c[2] | 0})`;

  /** Số ngẫu nhiên cố định theo hạt giống: đảo lúc nào cũng cùng một dáng. */
  function seeded(seed) {
    let s = seed >>> 0;
    return () => {
      s = (s + 0x6d2b79f5) >>> 0;
      let t = Math.imul(s ^ (s >>> 15), 1 | s);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  /** Khối lồi: tự xoay mặt nào quay vào trong ra ngoài. faces: [a, b, c, màu, tùy chọn]. */
  function solid(v, faces) {
    const mid = [0, 1, 2].map((k) => v.reduce((s, p) => s + p[k], 0) / v.length);
    return {
      v,
      f: faces.map(([a, b, c, color, opt]) => {
        const n = normal(v[a], v[b], v[c]);
        const out = n[0] * (v[a][0] - mid[0]) + n[1] * (v[a][1] - mid[1]) + n[2] * (v[a][2] - mid[2]);
        return out < 0 ? [a, c, b, color, opt] : [a, b, c, color, opt];
      }),
    };
  }
  function normal(a, b, c) {
    const ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2];
    const wx = c[0] - a[0], wy = c[1] - a[1], wz = c[2] - a[2];
    const n = [uy * wz - uz * wy, uz * wx - ux * wz, ux * wy - uy * wx];
    const l = Math.hypot(...n) || 1;
    return [n[0] / l, n[1] / l, n[2] / l];
  }

  /** Hình nón hay trụ nhiều cạnh. top = 0 là nón. */
  function cone(x, y, z, r, top, h, sides, colorAt, depth = 1, spin = 0) {
    const v = [];
    const f = [];
    for (let i = 0; i < sides; i++) {
      const a = spin + (i / sides) * Math.PI * 2;
      v.push([x + Math.cos(a) * r, y, z + Math.sin(a) * r * depth]);
    }
    if (top === 0) {
      v.push([x, y + h, z]);
      for (let i = 0; i < sides; i++) f.push([i, (i + 1) % sides, sides, colorAt(i)]);
    } else {
      for (let i = 0; i < sides; i++) {
        const a = spin + (i / sides) * Math.PI * 2;
        v.push([x + Math.cos(a) * top, y + h, z + Math.sin(a) * top * depth]);
      }
      for (let i = 0; i < sides; i++) {
        const j = (i + 1) % sides;
        f.push([i, j, sides + i, colorAt(i)], [j, sides + j, sides + i, colorAt(i)]);
        if (i > 1) f.push([sides, sides + i - 1, sides + i, colorAt(i)]);
      }
    }
    return solid(v, f);
  }

  /** Khối tròn 20 mặt, bóp theo từng trục. */
  const ICO = (() => {
    const t = (1 + Math.sqrt(5)) / 2;
    const l = Math.hypot(1, t);
    const v = [[-1, t, 0], [1, t, 0], [-1, -t, 0], [1, -t, 0], [0, -1, t], [0, 1, t], [0, -1, -t], [0, 1, -t], [t, 0, -1], [t, 0, 1], [-t, 0, -1], [-t, 0, 1]];
    const f = [[0, 11, 5], [0, 5, 1], [0, 1, 7], [0, 7, 10], [0, 10, 11], [1, 5, 9], [5, 11, 4], [11, 10, 2], [10, 7, 6], [7, 1, 8], [3, 9, 4], [3, 4, 2], [3, 2, 6], [3, 6, 8], [3, 8, 9], [4, 9, 5], [2, 4, 11], [6, 2, 10], [8, 6, 7], [9, 8, 1]];
    return { v: v.map((p) => p.map((q) => q / l)), f };
  })();
  function blob(x, y, z, rx, ry, rz, color) {
    return solid(ICO.v.map((p) => [x + p[0] * rx, y + p[1] * ry, z + p[2] * rz]), ICO.f.map((q) => [...q, color]));
  }

  /** Gom tam giác của một khung hình rồi vẽ. Trục: x phải, y lên, z về phía người xem. */
  function createScene() {
    const tris = [];
    let cam = null;
    let light = null;

    function begin(camera, lighting) {
      tris.length = 0;
      cam = { ...camera, cy: Math.cos(camera.yaw), sy: Math.sin(camera.yaw), ct: Math.cos(camera.tilt), st: Math.sin(camera.tilt) };
      light = lighting;
    }
    /** Điểm trong thế giới → [x, y trên màn hình, độ gần]. */
    function project(p) {
      const x = p[0] * cam.cy + p[2] * cam.sy;
      const z = p[2] * cam.cy - p[0] * cam.sy;
      return [cam.x + x * cam.scale, cam.y - (p[1] * cam.ct - z * cam.st) * cam.scale, z * cam.ct + p[1] * cam.st];
    }
    /** move(p): đổi chỗ từng đỉnh (đung đưa, trôi). order: đẩy cả khối ra trước hay ra sau. */
    function add(mesh, { move = null, order = 0, tint = null, both = false } = {}) {
      const pts = mesh.v.map((p) => (move ? move(p) : p));
      const scr = pts.map(project);
      for (const [a, b, c, color, opt] of mesh.f) {
        const [p, q, r] = [scr[a], scr[b], scr[c]];
        const area = (q[0] - p[0]) * (r[1] - p[1]) - (q[1] - p[1]) * (r[0] - p[0]);
        // y màn hình hướng xuống nên mặt ngoài nhìn thấy có diện tích âm.
        if (area >= 0 && !both) continue;
        let fill;
        if (opt?.glow) fill = opt.glow;
        else {
          let n = normal(pts[a], pts[b], pts[c]);
          if (area >= 0) n = n.map((v) => -v);
          const lit = Math.max(0, n[0] * light.dir[0] + n[1] * light.dir[1] + n[2] * light.dir[2]);
          let base = tint ? tint(color, n, opt) : color;
          fill = [0, 1, 2].map((k) => Math.min(255, base[k] * (light.ambient[k] + light.sun[k] * lit)));
        }
        tris.push({ p, q, r, fill, d: (p[2] + q[2] + r[2]) / 3 + order });
      }
    }
    function flush(c) {
      tris.sort((a, b) => a.d - b.d);
      c.lineWidth = 0.5;
      c.lineJoin = "round";
      for (const { p, q, r, fill } of tris) {
        // Viền cùng màu che khe hở giữa hai tam giác kề nhau.
        c.fillStyle = c.strokeStyle = css(fill);
        c.beginPath();
        c.moveTo(p[0], p[1]);
        c.lineTo(q[0], q[1]);
        c.lineTo(r[0], r[1]);
        c.closePath();
        c.fill();
        c.stroke();
      }
      const n = tris.length;
      tris.length = 0;
      return n;
    }
    return { begin, project, add, flush };
  }

  globalThis.IslandPoly = { rgb, mix, css, seeded, solid, cone, blob, normal, createScene };
})();
