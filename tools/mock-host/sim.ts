// Tín hiệu giả lập. Tên và payload theo plugin-api-spec mục 5.
import type { MediaAction } from "../../src/shared/bindings";

export type Emit = (name: string, payload: unknown) => void;

/** Mức các núm chỉnh trên trang. */
export interface Knobs {
  /** Lệch giờ, tính bằng giờ. */
  hourShift: number;
  /** Có nhạc giả không. */
  music: boolean;
  cpu: number;
  memory: number;
  brightness: number;
  theme: "light" | "dark";
  mic: number;
}

const TRACKS = [
  { title: "Đêm trên taskbar", artist: "Ban nhạc Thử", album: "Host giả", seconds: 95, hue: 210 },
  { title: "A Very Long Song Title That Will Not Fit Anywhere", artist: "Nobody & The Testers", album: null, seconds: 240, hue: 20 },
  { title: "Không ảnh bìa", artist: null, album: null, seconds: 60, hue: null },
];

function cover(hue: number | null): string | null {
  if (hue === null) return null;
  const c = document.createElement("canvas");
  c.width = c.height = 128;
  const g = c.getContext("2d")!;
  g.fillStyle = `hsl(${hue} 70% 45%)`;
  g.fillRect(0, 0, 128, 128);
  g.fillStyle = `hsl(${hue + 40} 90% 70%)`;
  g.beginPath();
  g.arc(64, 64, 38, 0, 7);
  g.fill();
  return c.toDataURL("image/png");
}

export class Simulator {
  readonly names = ["cursor", "time", "audio", "brightness", "system", "mic", "media.nowPlaying", "sys.load"];
  private wanted = new Set<string>();
  private track = 0;
  private status: "playing" | "paused" | "stopped" = "paused";
  private position = 0;
  private at = Date.now();

  constructor(
    private readonly emit: Emit,
    readonly knobs: Knobs,
  ) {
    setInterval(() => this.push("time"), 1000);
    setInterval(() => this.push("sys.load"), 1000);
    setInterval(() => this.push("audio"), 33);
    setInterval(() => this.push("mic"), 50);
    setInterval(() => {
      if (this.now() >= TRACKS[this.track]!.seconds) this.media("next");
    }, 500);
  }

  /** Plugin vừa bắt đầu nghe thêm: gửi giá trị đầu. */
  subscribe(names: string[]): void {
    const fresh = names.filter((n) => !this.wanted.has(n));
    this.wanted = new Set(names);
    fresh.forEach((n) => this.push(n));
  }

  push(name: string): void {
    if (!this.wanted.has(name) || name === "cursor") return;
    this.emit(name, this.payload(name));
  }

  /** Như `media.control` thật. `false` khi không có app nhạc. */
  media(action: MediaAction): boolean {
    if (this.status === "stopped") return false;
    this.position = this.now();
    if (action === "toggle") this.status = this.status === "playing" ? "paused" : "playing";
    if (action === "play") this.status = "playing";
    if (action === "pause") this.status = "paused";
    if (action === "next" || action === "previous") {
      this.track = (this.track + (action === "next" ? 1 : TRACKS.length - 1)) % TRACKS.length;
      this.position = 0;
    }
    this.at = Date.now();
    this.push("media.nowPlaying");
    return true;
  }

  /** Mở hay đóng app nhạc giả. */
  setPlayer(on: boolean): void {
    this.position = 0;
    this.at = Date.now();
    this.status = on ? "playing" : "stopped";
    this.push("media.nowPlaying");
  }

  private now(): number {
    return this.position + (this.status === "playing" ? (Date.now() - this.at) / 1000 : 0);
  }

  private payload(name: string): unknown {
    const k = this.knobs;
    const wave = (hz: number, phase = 0) => (Math.sin((Date.now() / 1000) * hz * 2 * Math.PI + phase) + 1) / 2;
    switch (name) {
      case "time": {
        const d = new Date(Date.now() + k.hourShift * 3_600_000);
        return {
          iso: d.toISOString(),
          hour: d.getHours(),
          minute: d.getMinutes(),
          second: d.getSeconds(),
          weekday: d.getDay(),
          timezone: Intl.DateTimeFormat().resolvedOptions().timeZone,
        };
      }
      case "audio": {
        // Nhịp 120 BPM, trầm đập mạnh hơn.
        const beat = k.music ? Math.pow(1 - ((Date.now() / 500) % 1), 3) : 0;
        const bands = Array.from({ length: 32 }, (_, i) =>
          k.music ? Math.min(1, beat * (1 - i / 40) * 0.7 + wave(0.3 + i / 9, i) * 0.3) : 0,
        );
        return { level: k.music ? 0.35 + beat * 0.5 : 0, bands };
      }
      case "brightness":
        return { supported: true, value: k.brightness };
      case "system":
        return { theme: k.theme, accent: "#0078d4", onBattery: false };
      case "mic":
        return { supported: true, active: k.mic > 0, level: k.mic };
      case "sys.load":
        return { supported: true, cpu: k.cpu, memory: k.memory };
      case "media.nowPlaying": {
        const t = TRACKS[this.track]!;
        const on = this.status !== "stopped";
        return {
          supported: true,
          status: this.status,
          title: on ? t.title : null,
          artist: on ? t.artist : null,
          album: on ? t.album : null,
          cover: on ? cover(t.hue) : null,
          position: on ? this.now() : null,
          duration: on ? t.seconds : null,
          updatedAt: Date.now(),
          canToggle: on,
          canNext: on,
          canPrevious: on,
        };
      }
      default:
        return null;
    }
  }
}
