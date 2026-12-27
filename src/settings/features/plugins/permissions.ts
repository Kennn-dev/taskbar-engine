// Quyền của plugin thành câu người dùng đọc được.
import type { Capability, Signal } from "../../api/client";
import { getLang, pick, t } from "../../i18n";

/** Tín hiệu đụng tới riêng tư: hiện nổi bật hơn. */
const SENSITIVE_SIGNALS = new Set(["mic", "media.nowPlaying"]);

export interface Permission {
  key: string;
  text: string;
  /** Người dùng nên để ý. */
  warn: boolean;
  /** Bản cập nhật xin thêm quyền này. */
  isNew: boolean;
}

export function permissionsOf(
  capabilities: Capability[],
  signals: Signal[],
  added: Capability[] = [],
): Permission[] {
  const fresh = new Set(added.map((c) => JSON.stringify(c)));
  return capabilities.map((c) => {
    const key = JSON.stringify(c);
    const isNew = fresh.has(key);
    switch (c.kind) {
      case "signal": {
        const s = signals.find((x) => x.name === c.name);
        // Tín hiệu app chưa biết: hiện tên thô, không giấu.
        const text = pick(s?.permissionLabel, getLang(), c.name);
        return { key, text, warn: SENSITIVE_SIGNALS.has(c.name), isNew };
      }
      case "network":
        return {
          key,
          text: t("perm.network", undefined, { host: c.host }),
          warn: true,
          isNew,
        };
      case "interactive":
        return { key, text: t("perm.interactive"), warn: false, isNew };
      case "action":
        return { key, text: t(`perm.action.${c.name}`), warn: false, isNew };
    }
  });
}

/** Câu nói plugin không làm được gì. */
export const limitsOf = (capabilities: Capability[]) =>
  t(
    capabilities.some((c) => c.kind === "network")
      ? "perm.limitsNetwork"
      : "perm.limits",
  );
