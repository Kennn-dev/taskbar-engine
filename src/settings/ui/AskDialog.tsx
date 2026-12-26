// Hộp hỏi lại trước một việc khó lấy lại, hoặc báo một việc không làm được.
import type { ReactNode } from "react";
import { Layer } from "./Layer";

export function AskDialog({
  title,
  file,
  children,
  no,
  yes,
  danger = false,
  busy = false,
  onNo,
  onYes,
}: {
  title: string;
  /** Tên file đang nói tới, hiện thành một ô riêng. */
  file?: string;
  children: ReactNode;
  no: string;
  yes: string;
  danger?: boolean;
  busy?: boolean;
  onNo(): void;
  onYes(): void;
}) {
  return (
    <div className="scrim">
      <Layer
        role="alertdialog"
        labelledBy="ask-title"
        describedBy="ask-text"
        className="dialog ask"
        onClose={() => !busy && onNo()}
      >
        <h1 id="ask-title">{title}</h1>
        <div id="ask-text" className="ask-text">
          {file && <p className="file-name">{file}</p>}
          {children}
        </div>
        <div className="actions">
          <button
            type="button"
            className="btn"
            data-first
            data-ask-no
            disabled={busy}
            onClick={onNo}
          >
            {no}
          </button>
          <button
            type="button"
            className={danger ? "btn danger" : "btn primary"}
            data-ask-yes
            disabled={busy}
            onClick={onYes}
          >
            {yes}
          </button>
        </div>
      </Layer>
    </div>
  );
}
