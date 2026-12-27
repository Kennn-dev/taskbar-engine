// Cửa sổ cài đặt: cột cảnh, cột plugin của cảnh, và phần chính (sửa plugin hoặc Thư viện).
// Mọi lệnh đi từ đây; các phần bên trong chỉ hiện dữ liệu và báo người dùng vừa bấm gì.
import { useCallback, useEffect, useState } from "react";
import type {
  AddedImages,
  ImportDone,
  ImportPreview,
  Instance,
  Plugin,
  SettingsApi,
} from "./api/client";
import { BackupPage } from "./features/backup/BackupPage";
import { useBackup } from "./features/backup/useBackup";
import { DevTab } from "./features/dev/DevTab";
import { GeneralPage, TaskbarPage } from "./features/global/GlobalPages";
import { SettingsScreen, type Page } from "./features/global/SettingsScreen";
import { BatchDialog } from "./features/plugins/BatchDialog";
import { Library, LibraryFilters, type Filter } from "./features/plugins/Library";
import { InfoDialog, InstallDialog } from "./features/plugins/PluginDialog";
import { UninstallDialog } from "./features/plugins/UninstallDialog";
import { useInstall, type BatchDone } from "./features/plugins/useInstall";
import { EmptyScene } from "./features/scenes/EmptyScene";
import { InstancePane } from "./features/scenes/InstancePane";
import {
  inOrder,
  nameOfPlugin,
  namesOf,
  stateOf,
  takesImages,
} from "./features/scenes/instances";
import { LayerList } from "./features/scenes/LayerList";
import { toAvatar } from "./features/scenes/avatar";
import { SceneHeader } from "./features/scenes/SceneHeader";
import { SceneRail } from "./features/scenes/SceneRail";
import { TitleBar } from "./features/window/TitleBar";
import { getLang, pick, t } from "./i18n";
import { AskDialog } from "./ui/AskDialog";
import { GearIcon } from "./ui/icons";
import { NoticeBar } from "./ui/NoticeBar";
import { Switch } from "./ui/Switch";
import { useKeepFocus } from "./ui/useKeepFocus";
import { useMotion } from "./ui/useMotion";
import { useNotice } from "./ui/useNotice";
import { useWindowFocus } from "./ui/useWindowFocus";
import { useAppData } from "./useAppData";

type Dialog =
  | { kind: "info" | "uninstall"; pluginId: string }
  | { kind: "deleteScene"; sceneId: string }
  | null;

const zipName = (p: Plugin) => `${p.id}-${p.version}.zip`;

/** React 18 chưa có kiểu cho `inert`; thuộc tính thì vẫn đưa ra trang. */
const inertWhen = (on: boolean) => (on ? { inert: "" } : {}) as object;

export function App({ api }: { api: SettingsApi }) {
  const notices = useNotice();
  const { say, fail, clearError } = notices;
  const data = useAppData(api, fail);
  const { book, plugins, pluginOf } = data;
  const backup = useBackup(api.backup, notices, book !== null);

  const [screen, setScreen] = useState<"scene" | "library">("scene");
  const [filter, setFilter] = useState<Filter>("all");
  const [query, setQuery] = useState("");
  /** Instance người dùng tự chọn; chưa chọn thì hiện lớp trên cùng. */
  const [picked, setPicked] = useState<string | null>(null);
  const [page, setPage] = useState<Page | null>(null);
  const [dialog, setDialog] = useState<Dialog>(null);
  /** Id cảnh đang đổi tên. */
  const [renaming, setRenaming] = useState<string | null>(null);
  const [order, setOrder] = useState<string[] | null>(null);
  const [erasing, setErasing] = useState(false);
  const closeDialog = useCallback(() => setDialog(null), []);
  const focused = useWindowFocus();

  const run = useCallback(
    (op: () => Promise<unknown>) => {
      clearError();
      return data.run(op);
    },
    [clearError, data.run],
  );

  const instances = inOrder(book?.instances ?? [], order);
  const top = instances[instances.length - 1];
  const selected = instances.find((i) => i.id === picked) ?? top;
  const names = namesOf(instances, pluginOf);
  const masterOn = book?.global.enabled ?? true;
  const sceneName = book?.activeSceneName ?? "";

  // Viền quanh plugin đang sửa trên taskbar thật: chỉ khi người dùng tự chọn nó và đang ở
  // cửa sổ này, để taskbar không có viền suốt lúc cửa sổ nằm phía sau.
  const highlighted =
    focused && screen === "scene" && !page && selected?.id === picked
      ? (selected && pluginOf(selected.pluginId) && picked) || null
      : null;
  useEffect(() => {
    if (!highlighted) return;
    // Viền chỉ để dễ nhìn: không vẽ được thì việc sửa vẫn chạy.
    api.scenes.highlightInstance(highlighted).catch(() => {});
    return () => void api.scenes.highlightInstance(null).catch(() => {});
  }, [api, highlighted]);

  const showInstance = (id: string | null) => {
    setPicked(id);
    setScreen("scene");
    setDialog(null);
    setPage(null);
  };

  const addImages = async (inst: Instance, paths: string[]) => {
    if (paths.length === 0) return;
    const box: { got: AddedImages | null } = { got: null };
    await run(async () => {
      box.got = await api.scenes.addImages(inst.id, paths);
    });
    const { got } = box;
    if (!got) return;
    const last = got.ids[got.ids.length - 1];
    if (last) {
      showInstance(last);
      say(
        t("images.added", undefined, {
          count: String(got.ids.length),
          scene: sceneName,
        }),
      );
    }
    if (got.failed.length > 0)
      fail(t("images.failed", undefined, { files: got.failed.join(", ") }));
  };

  const pickImages = async (inst: Instance) => {
    let paths: string[] = [];
    await run(async () => {
      paths = await api.scenes.pickImages();
    });
    await addImages(inst, paths);
  };

  const install = useInstall(api.plugins, fail, closeDialog, (paths) => {
    const here = screen === "scene" && !page && !dialog && selected;
    if (!here || !takesImages(pluginOf(here.pluginId))) return false;
    void addImages(here, paths);
    return true;
  });

  const switchScene = async (id: string) => {
    if (!book || id === book.activeSceneId) return setScreen("scene");
    const was = { id: book.activeSceneId, name: book.activeSceneName };
    const name = book.scenes.find((s) => s.id === id)?.name ?? "";
    if (!(await run(() => api.scenes.setActiveScene(id)))) return;
    // Sau khi đã đổi, để cảnh cũ không kịp nháy sang plugin khác.
    setPicked(null);
    setScreen("scene");
    say(t("scene.switched", undefined, { name }), {
      label: t("scene.back", undefined, { name: was.name }),
      run: () => {
        setPicked(null);
        void run(() => api.scenes.setActiveScene(was.id));
      },
    });
  };

  const newScene = async () => {
    if (!book) return;
    let n = book.scenes.length + 1;
    const nameOf = (i: number) => t("scene.numbered", undefined, { n: `${i}` });
    while (book.scenes.some((s) => s.name === nameOf(n))) n++;
    let created: string | null = null;
    const ok = await run(async () => {
      created = await api.scenes.createScene(nameOf(n));
      await api.scenes.setActiveScene(created);
    });
    if (!ok) return;
    showInstance(null);
    setRenaming(created);
  };

  const setAvatar = async (id: string, file: File | null) => {
    let avatar: string | null = null;
    try {
      if (file) avatar = await toAvatar(file);
    } catch {
      fail(t("scene.avatarBad"));
      return;
    }
    clearError();
    await run(() => api.scenes.setSceneAvatar(id, avatar));
  };

  const deleteScene = async () => {
    if (!book) return;
    const { activeSceneId: id, activeSceneName: name } = book;
    const ok = await run(() => api.scenes.deleteScene(id));
    showInstance(null);
    if (ok) say(t("scene.deleted", undefined, { name }));
  };

  const add = async (p: Plugin) => {
    let id: string | null = null;
    const ok = await run(async () => {
      id = await api.scenes.addInstance(p.id);
    });
    if (!ok) return;
    showInstance(id);
    say(
      t("plugin.added", undefined, {
        name: nameOfPlugin(p, p.id),
        scene: sceneName,
      }),
    );
  };

  /** Mở phần sửa của `pluginId` trong cảnh đang dùng (lớp trên cùng nếu có nhiều). */
  const edit = (pluginId: string) => {
    const inst = [...instances].reverse().find((i) => i.pluginId === pluginId);
    if (inst) showInstance(inst.id);
  };

  const share = async (
    p: Plugin,
    done: string,
    op: () => Promise<boolean>,
  ) => {
    let saved = false;
    await run(async () => {
      saved = await op();
    });
    if (saved) say(t(done, undefined, { name: nameOfPlugin(p, p.id) }));
  };

  const undo = (id: string) => ({
    label: t("undo"),
    run: () => {
      showInstance(id);
      void run(() => api.scenes.undoInstanceChange(id));
    },
  });

  const confirmInstall = async (addToScene: boolean) => {
    const p = install.preview;
    if (!p) return;
    const name = pick(p.name, getLang(), p.pluginId);
    const box: { done: ImportDone | null } = { done: null };
    await run(async () => {
      box.done = await install.confirm(addToScene);
    });
    const { done } = box;
    if (!done) return;
    if (done.addFailed) {
      setPage(null);
      setScreen("library");
      fail(t(p.setupOnly ? "install.setupFailed" : "install.addFailed"));
    } else if (done.instanceId) {
      showInstance(done.instanceId);
      say(t("plugin.added", undefined, { name, scene: sceneName }));
    } else if (p.currentVersion) {
      say(t("install.updated", undefined, { name, version: p.version }));
    } else {
      setPage(null);
      // Đang thiếu trong cảnh này thì cho thấy nó đã hiện lại; không thì về Thư viện.
      if (instances.some((i) => i.pluginId === p.pluginId)) edit(p.pluginId);
      else setScreen("library");
      say(t("install.installed", undefined, { name }));
    }
  };

  /**
   * Cảnh đang dùng đã có plugin này thì cài xong là hiện lại, không cần thêm bản nữa.
   * Gói kèm cấu hình của người gửi thì luôn là một bản khác.
   */
  const canAdd = (p: ImportPreview) =>
    p.hasPreset || (!p.currentVersion && !isUsed(p.pluginId));

  const confirmBatch = async (picked: Set<string>, addToScene: boolean) => {
    const box: { done: BatchDone | null } = { done: null };
    await run(async () => {
      box.done = await install.confirmBatch(
        picked,
        (p) => p.setupOnly || (addToScene && canAdd(p)),
      );
    });
    const { done } = box;
    if (!done || done.installed + done.updated + done.added + done.addFailed === 0)
      return;
    if (done.instanceId) showInstance(done.instanceId);
    else if (done.installed > 0) {
      setPage(null);
      setScreen("library");
    }
    if (done.addFailed > 0) {
      fail(
        t("install.manyAddFailed", undefined, { count: String(done.addFailed) }),
      );
      return;
    }
    if (done.installed + done.updated === 0) {
      say(
        t("install.manyAdded", undefined, {
          count: String(done.added),
          scene: sceneName,
        }),
      );
      return;
    }
    const key =
      done.updated === 0 ? "Done" : done.installed === 0 ? "Updated" : "Both";
    say(
      t(`install.many${key}`, undefined, {
        count: String(done.installed || done.updated),
        updated: String(done.updated),
      }),
    );
  };

  const uninstall = async (p: Plugin, eraseData: boolean) => {
    setErasing(true);
    const ok = await run(() => api.plugins.removePlugin(p.id, eraseData));
    setErasing(false);
    setDialog(null);
    if (!ok) return;
    const name = nameOfPlugin(p, p.id);
    const done = p.hidesBuiltin ? "uninstall.builtinDone" : "uninstall.done";
    say(t(eraseData ? "uninstall.erased" : done, undefined, { name }));
  };

  const running = instances.filter(
    (i) => stateOf(i, masterOn) === "running",
  ).length;
  const enabled = instances.filter(
    (i) => i.enabled && i.status !== "missing",
  ).length;
  const about =
    dialog && "pluginId" in dialog ? pluginOf(dialog.pluginId) : undefined;
  const place = {
    screen,
    scene: book?.activeSceneId ?? null,
    plugin: selected?.id ?? null,
  };
  const motion = useMotion(place, book?.scenes.map((s) => s.id) ?? []);
  useKeepFocus(place.screen, place.scene, place.plugin);
  // Khay có thể đổi cảnh lúc đang hỏi: câu hỏi cũ không áp cho cảnh mới.
  const asksDelete =
    dialog?.kind === "deleteScene" && dialog.sceneId === book?.activeSceneId;
  /** Có lớp phủ: phần dưới không nhận phím, trình đọc màn hình cũng bỏ qua. */
  const covered = !!(
    (page && book) ||
    about ||
    asksDelete ||
    install.preview ||
    install.bad ||
    install.batch
  );
  const isUsed = (id: string) => instances.some((i) => i.pluginId === id);

  return (
    <div className="window">
      <TitleBar
        api={api.window}
        book={book}
        place={page ? "settings" : screen}
        focused={focused}
      />
      <div className="app">
        <div className="base" data-motion={motion} {...inertWhen(covered)}>
        <SceneRail
          book={book}
          library={screen === "library"}
          onLibrary={() => setScreen("library")}
          onScene={(id) => void switchScene(id)}
          onNew={() => void newScene()}
        />

        <aside className="column">
          {screen === "library" ? (
            <LibraryFilters
              plugins={plugins}
              book={book}
              filter={filter}
              onFilter={setFilter}
            />
          ) : (
            book && (
              <>
                <SceneHeader
                  book={book}
                  renaming={renaming === book.activeSceneId}
                  onRenaming={(on) => setRenaming(on ? book.activeSceneId : null)}
                  onRename={(name) =>
                    run(() => api.scenes.renameScene(book.activeSceneId, name))
                  }
                  onAvatar={(id, file) => void setAvatar(id, file)}
                  onAdd={() => setScreen("library")}
                  onDelete={() =>
                    book &&
                    setDialog({ kind: "deleteScene", sceneId: book.activeSceneId })
                  }
                />
                <div className="column-list" key={book.activeSceneId}>
                  {book.tooMany && (
                    <p role="status" className="too-many" data-too-many>
                      {t("scene.tooMany", undefined, { count: String(enabled) })}
                    </p>
                  )}
                  <div className="list-title">
                    <span>{t("scene.plugins")}</span>
                    <button
                      type="button"
                      data-add
                      aria-label={t("scene.addHere")}
                      onClick={() => setScreen("library")}
                    >
                      +
                    </button>
                  </div>
                  {instances.length === 0 && (
                    <p className="list-note">{t("scene.none")}</p>
                  )}
                  <LayerList
                    instances={instances}
                    pluginOf={pluginOf}
                    names={names}
                    masterOn={masterOn}
                    selected={selected?.id ?? null}
                    onSelect={setPicked}
                    onToggle={(id, on) =>
                      void run(() => api.scenes.setInstanceEnabled(id, on))
                    }
                    onOrder={(ids) => {
                      setOrder(ids);
                      void run(() => api.scenes.reorderInstances(ids))
                        // Đã đổi tiếp thì thứ tự mới hơn vẫn đang chờ, đừng bỏ.
                        .finally(() => setOrder((o) => (o === ids ? null : o)));
                    }}
                  />
                  {instances.length > 1 && (
                    <p className="list-note small">{t("scene.layerHint")}</p>
                  )}
                </div>
              </>
            )
          )}
          <div className="column-foot">
            <Switch
              data-master
              aria-label={t("master.label")}
              checked={masterOn}
              disabled={!book}
              onChange={(on) =>
                void run(() => api.global.updateGlobal({ enabled: on }))
              }
            />
            <div>
              <strong>{t(masterOn ? "master.on" : "master.off")}</strong>
              <small>
                {!masterOn
                  ? t("master.offText")
                  : running
                    ? t("master.running", undefined, { count: String(running) })
                    : t("master.nothing")}
              </small>
            </div>
            <button
              type="button"
              className="gear"
              data-settings
              aria-label={t("settings.title")}
              title={t("settings.title")}
              onClick={() => setPage("general")}
            >
              <GearIcon />
            </button>
          </div>
        </aside>

        {screen === "library" ? (
          <Library
            plugins={plugins}
            book={book}
            filter={filter}
            query={query}
            busy={install.busy}
            onQuery={setQuery}
            onShowAll={() => {
              setQuery("");
              setFilter("all");
            }}
            onInstall={() => void install.pickPackages()}
            onAdd={(p) => void add(p)}
            onEdit={(p) => edit(p.id)}
            onInfo={(p) => setDialog({ kind: "info", pluginId: p.id })}
          />
        ) : !book ? (
          <main className="pane">
            <p role="status" className="loading">
              {t("loading")}
            </p>
          </main>
        ) : selected ? (
          <InstancePane
            key={selected.id}
            inst={selected}
            plugin={pluginOf(selected.pluginId)}
            book={book}
            instances={instances}
            pluginOf={pluginOf}
            names={names}
            fonts={data.fonts}
            on={{
              onSelect: setPicked,
              onInfo: (p) => setDialog({ kind: "info", pluginId: p.id }),
              onShare: (i, p) =>
                void share(p, "plugin.sharedSetup", () =>
                  api.scenes.exportInstance(i.id, zipName(p)),
                ),
              onRemove: (i) => {
                const at = instances.indexOf(i);
                const next = instances[at - 1] ?? instances[at + 1];
                const name = names.get(i.id) ?? "";
                void run(() => api.scenes.removeInstance(i.id)).then((ok) => {
                  if (!ok) return;
                  setPicked(next?.id ?? null);
                  say(t("plugin.takenOut", undefined, { name }), undo(i.id));
                });
              },
              onRetry: (i) => void run(() => api.scenes.retryInstance(i.id)),
              onReset: (i) => {
                const name = names.get(i.id) ?? "";
                void run(() => api.scenes.resetInstanceValues(i.id)).then(
                  (ok) => {
                    if (ok) say(t("form.wasReset", undefined, { name }), undo(i.id));
                  },
                );
              },
              onInstall: () => void install.pickPackages(),
              onOpenClicks: () => setPage("taskbar"),
              onLayout: (i, l) =>
                run(() => api.scenes.setInstanceLayout(i.id, l)),
              onOpacity: (i, v) =>
                run(() => api.scenes.setInstanceOpacity(i.id, v)),
              onInteractive: (i, v) =>
                void run(() => api.scenes.setInstanceInteractive(i.id, v)),
              onSound: (i, v) =>
                void run(() => api.scenes.setInstanceSound(i.id, v)),
              onValue: (i, key, value) =>
                run(() => api.scenes.updateInstanceValues(i.id, { [key]: value })),
              onAddImages: (i) => void pickImages(i),
              onPickImage: (i, key) =>
                void run(() => api.scenes.pickAndSetImage(i.id, key)),
            }}
          />
        ) : (
          <EmptyScene
            book={book}
            plugins={plugins}
            onAdd={(p) => void add(p)}
            onLibrary={() => setScreen("library")}
          />
        )}

        </div>

        {page && book && (
          <SettingsScreen
            page={page}
            onPage={setPage}
            onClose={() => setPage(null)}
          >
            {page === "general" && (
              <GeneralPage
                settings={book.global}
                onUpdate={(p) => run(() => api.global.updateGlobal(p))}
              />
            )}
            {page === "taskbar" && (
              <TaskbarPage
                settings={book.global}
                onUpdate={(p) => run(() => api.global.updateGlobal(p))}
              />
            )}
            {page === "backup" && <BackupPage backup={backup} />}
            {page === "dev" && <DevTab api={api.dev} visible />}
          </SettingsScreen>
        )}

        {dialog?.kind === "info" && about && (
          <InfoDialog
            key="info"
            plugin={about}
            signals={data.signals}
            sceneName={sceneName}
            inScene={isUsed(about.id)}
            onClose={closeDialog}
            onAdd={() => void add(about)}
            onEdit={() => edit(about.id)}
            onShare={() => {
              closeDialog();
              void share(about, "plugin.sharedRaw", () =>
                api.plugins.exportPlugin(about.id, zipName(about)),
              );
            }}
            onUninstall={() =>
              setDialog({ kind: "uninstall", pluginId: about.id })
            }
          />
        )}
        {dialog?.kind === "uninstall" && about && (
          <UninstallDialog
            key="uninstall"
            plugin={about}
            uses={
              book?.scenes.flatMap((s) => s.pluginIds).filter((p) => p === about.id)
                .length ?? 0
            }
            busy={erasing}
            onNo={closeDialog}
            onYes={(erase) => void uninstall(about, erase)}
          />
        )}
        {asksDelete && (
          <AskDialog
            key="deleteScene"
            title={t("scene.deleteAsk", undefined, { name: sceneName })}
            no={t("cancel")}
            yes={t("scene.deleteYes")}
            danger
            onNo={closeDialog}
            onYes={() => void deleteScene()}
          >
            <p>
              {t("scene.deleteText", undefined, {
                count: String(instances.length),
              })}
            </p>
          </AskDialog>
        )}
        {install.preview && (
          <InstallDialog
            key={install.preview.previewId}
            preview={install.preview}
            signals={data.signals}
            sceneName={sceneName}
            inScene={isUsed(install.preview.pluginId)}
            busy={install.busy}
            onCancel={() => void install.cancel()}
            onConfirm={(addToScene) => void confirmInstall(addToScene)}
          />
        )}
        {install.bad && (
          <AskDialog
            key="bad"
            title={t("install.badTitle")}
            file={install.bad.file}
            no={t("close")}
            yes={t("install.pickOther")}
            busy={install.busy}
            onNo={() => void install.cancel()}
            onYes={() => void install.pickPackages()}
          >
            <p>{install.bad.message}</p>
          </AskDialog>
        )}

        {install.batch && (
          <BatchDialog
            key="batch"
            batch={install.batch}
            signals={data.signals}
            sceneName={sceneName}
            canAdd={canAdd}
            busy={install.busy}
            onCancel={() => void install.cancel()}
            onPickOther={() => void install.pickPackages()}
            onConfirm={(picked, add) => void confirmBatch(picked, add)}
          />
        )}

        <NoticeBar notices={notices} />
      </div>
    </div>
  );
}
