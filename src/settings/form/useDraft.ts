// Bản nháp cho ô gõ chữ. Giá trị từ Rust về chậm (IPC + lưu file), nên ô giữ chữ đang gõ;
// chỉ nhận lại giá trị từ ngoài khi ô không có focus. Trong lúc bộ gõ (Telex/Unikey, IME)
// đang ghép chữ thì chưa gửi, gửi một lần khi ghép xong.
import { useEffect, useRef, useState } from "react";

export function useDraft(external: string, send: (v: string) => void) {
  const [draft, setDraft] = useState(external);
  const focused = useRef(false);
  const composing = useRef(false);
  useEffect(() => {
    if (!focused.current) setDraft(external);
  }, [external]);
  return {
    value: draft,
    onFocus: () => {
      focused.current = true;
    },
    onBlur: () => {
      focused.current = false;
      setDraft(external);
    },
    onCompositionStart: () => {
      composing.current = true;
    },
    onCompositionEnd: (e: { currentTarget: { value: string } }) => {
      composing.current = false;
      send(e.currentTarget.value);
    },
    onChange: (e: { target: { value: string } }) => {
      setDraft(e.target.value);
      if (!composing.current) send(e.target.value);
    },
  };
}
