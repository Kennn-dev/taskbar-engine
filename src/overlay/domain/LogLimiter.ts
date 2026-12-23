// Giới hạn lượng log mỗi plugin ghi ra file: plugin log trong vòng lặp vẽ sẽ đẩy hết
// log hữu ích khỏi file (tổng 3 MB) và làm bận kênh gọi sang Rust.
export const LOG_LINES_PER_SECOND = 50;
export const LOG_CHARS_PER_SECOND = 10_000;

type Used = { since: number; lines: number; chars: number; dropped: number };

export class LogLimiter {
  private readonly used = new Map<string, Used>();

  constructor(private readonly now: () => number = () => performance.now()) {}

  /**
   * `text`: dòng được ghi, `null` là bỏ. `make` chỉ chạy khi còn hạn mức.
   * `dropped`: số dòng đã bỏ kể từ lần ghi được trước đó.
   */
  take(instanceId: string, make: () => string): { text: string | null; dropped: number } {
    const now = this.now();
    let u = this.used.get(instanceId);
    let dropped = 0;
    if (!u || now - u.since >= 1000) {
      dropped = u?.dropped ?? 0;
      // Instance đã gỡ thì không log nữa: dọn khi danh sách dài.
      if (this.used.size > 100) this.used.clear();
      u = { since: now, lines: 0, chars: 0, dropped: 0 };
      this.used.set(instanceId, u);
    }
    if (u.lines >= LOG_LINES_PER_SECOND || u.chars >= LOG_CHARS_PER_SECOND) {
      u.dropped += 1;
      return { text: null, dropped: 0 };
    }
    const text = make();
    u.lines += 1;
    u.chars += text.length;
    return { text, dropped };
  }
}
