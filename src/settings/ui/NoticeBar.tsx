import { t } from "../i18n";
import { Fading } from "./Fading";
import { CloseIcon } from "./icons";
import type { Notices } from "./useNotice";

export function NoticeBar({ notices }: { notices: Notices }) {
  const n = notices.notice;
  const bar = n && (
    <Fading
      key={n.id}
      className={`notice ${n.kind}`}
      onMouseEnter={() => notices.hold(true)}
      onMouseLeave={() => notices.hold(false)}
      onFocus={() => notices.hold(true)}
      onBlur={() => notices.hold(false)}
    >
      <span data-notice-text>{n.text}</span>
      {n.action && (
        <button
          type="button"
          className="notice-action"
          data-notice-action
          onClick={() => {
            const { run } = n.action!;
            notices.close();
            run();
          }}
        >
          {n.action.label}
        </button>
      )}
      <button
        type="button"
        className="notice-close"
        aria-label={t("notice.close")}
        onClick={notices.close}
      >
        <CloseIcon />
      </button>
    </Fading>
  );
  // Hai vùng luôn có mặt trong trang thì trình đọc màn hình mới đọc nội dung mới.
  return (
    <div className="notices">
      <div role="status">{n?.kind === "info" && bar}</div>
      <div role={n?.kind === "error" ? "alert" : undefined}>
        {n?.kind === "error" && bar}
      </div>
    </div>
  );
}
