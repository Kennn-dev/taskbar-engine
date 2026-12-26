// Mục "Viết plugin": nạp thư mục plugin đang viết, xem log theo từng plugin đang chạy.
import { useCallback, useEffect, useState } from "react";
import {
  toUiError,
  type DevApi,
  type LogLine,
  type Plugin,
  type SceneBook,
} from "../../api/client";
import { pick, t, type Lang } from "../../i18n";

const REFRESH_MS = 2000;
const text = (l: LogLine) => `${l.time} ${l.level} ${l.message}`;

export function DevTab({ api, visible }: { api: DevApi; visible: boolean }) {
  const [book, setBook] = useState<SceneBook | null>(null);
  const [plugins, setPlugins] = useState<Plugin[]>([]);
  const [of, setOf] = useState<string | null>(null);
  const [logs, setLogs] = useState<LogLine[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [readError, setReadError] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const lang: Lang = book?.language === "en" ? "en" : "vi";

  const run = useCallback(async (op: () => Promise<unknown>) => {
    try {
      await op();
      setError(null);
      return true;
    } catch (e) {
      setError(toUiError(e).message);
      return false;
    }
  }, []);

  useEffect(() => {
    const reload = () =>
      Promise.all([api.getSceneBook(), api.listPlugins()]).then(
        ([b, p]) => {
          setBook(b);
          setPlugins(p);
        },
        (e) => setError(toUiError(e).message),
      );
    void reload();
    return api.onChanged(() => void reload());
  }, [api]);

  // Instance bị gỡ hoặc đổi cảnh: quay về log chung.
  const gone = of !== null && book && !book.instances.some((i) => i.id === of);
  useEffect(() => {
    if (gone) setOf(null);
  }, [gone]);

  useEffect(() => {
    if (!visible) return;
    let live = true;
    let timer: ReturnType<typeof setTimeout> | undefined;
    // Hẹn lần sau khi lần này xong, để các câu trả lời không về lộn thứ tự.
    const read = async () => {
      try {
        const l = await api.readRecentLogs(of);
        if (live) {
          setLogs(l);
          setReadError(null);
        }
      } catch (e) {
        if (live) setReadError(toUiError(e).message);
      }
      if (live) timer = setTimeout(() => void read(), REFRESH_MS);
    };
    void read();
    return () => {
      live = false;
      clearTimeout(timer);
    };
  }, [api, of, visible]);

  useEffect(() => {
    if (!copied) return;
    const timer = setTimeout(() => setCopied(false), 2000);
    return () => clearTimeout(timer);
  }, [copied]);

  const nameOf = (id: string) => {
    const p = plugins.find((x) => x.id === id);
    return p ? pick(p.name, lang, id) : id;
  };
  const dev = plugins.filter((p) => p.source === "dev");

  return (
    <div className="dev-page">
      <p className="muted lead">{t("dev.lead", lang)}</p>
      {(error ?? readError) && (
        <p role="alert" className="panel error" onClick={() => setError(null)}>
          {error ?? readError}
        </p>
      )}
      <section className="card option">
        <ul data-dev-plugins>
          {dev.length === 0 && (
            <li className="muted">{t("dev.none", lang)}</li>
          )}
          {dev.map((p) => (
            <li key={p.id}>
              <strong>{pick(p.name, lang, p.id)}</strong>
              <small>
                {p.id} {p.version}
              </small>
            </li>
          ))}
        </ul>
        <button
          type="button"
          className="btn primary"
          data-load-folder
          onClick={() =>
            void run(async () => {
              const path = await api.pickFolder();
              if (path) await api.loadDevPlugin(path);
            })
          }
        >
          {t("dev.load", lang)}
        </button>
      </section>

      <div className="log-bar">
        <h3>{t("dev.logs", lang)}</h3>
        <select
          className="input"
          data-log-of
          aria-label={t("dev.logsOf", lang)}
          value={of ?? ""}
          onChange={(e) => {
            setLogs([]);
            setOf(e.target.value || null);
          }}
        >
          <option value="">{t("dev.allLogs", lang)}</option>
          {book?.instances.map((i) => (
            <option key={i.id} value={i.id}>
              {nameOf(i.pluginId)} ({i.id.slice(0, 8)})
            </option>
          ))}
        </select>
        <span className="grow" role="status">
          {copied && t("dev.copied", lang)}
        </span>
        <button
          type="button"
          className="btn"
          data-copy-logs
          disabled={logs.length === 0}
          onClick={() =>
            void run(() => api.copyText(logs.map(text).join("\n"))).then(
              setCopied,
            )
          }
        >
          {t("dev.copy", lang)}
        </button>
        <button
          type="button"
          className="btn"
          data-open-logs
          onClick={() => void run(() => api.openLogFolder())}
        >
          {t("dev.openLogs", lang)}
        </button>
        <button
          type="button"
          className="btn"
          data-devtools
          onClick={() => void run(() => api.openOverlayDevtools())}
        >
          {t("dev.devtools", lang)}
        </button>
      </div>
      <pre data-logs tabIndex={0} aria-label={t("dev.logs", lang)}>
        {logs.map(text).join("\n")}
      </pre>
    </div>
  );
}
