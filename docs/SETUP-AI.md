# Cài đặt một lần (Nhat làm trên Windows)

1. Cài **Git for Windows**, **Node 20+**, **Rust stable** (`rustup`), **Visual Studio Build Tools** (C++), và **WebView2** (Windows 11 có sẵn). Tauri cần các thứ này.
2. Trong `D:\Coding\taskbar-engine`, mở Git Bash:
   ```
   git init -b main
   git config core.hooksPath scripts/git-hooks
   git add . && git commit -m "chore: docs và bộ khung quản lý AI"
   ```
3. Tạo repo trên GitHub, rồi `git remote add origin …` và `git push -u origin main`.
4. Cài GitHub CLI (`gh`) và chạy `gh auth login`, để `/milestone` mở được PR.
5. Mở Claude Code trong thư mục repo. Claude tự đọc `CLAUDE.md`, skill, hook và lệnh trong `.claude/`.

## Dùng hằng ngày

```
/next        # làm task kế tiếp
/review      # (task rủi ro cao) reviewer độc lập
/handoff     # chốt task, ghi progress, commit
/clear       # xóa ngữ cảnh trước task sau
/milestone M1   # hết mốc: review cả nhánh, checklist QA, mở PR
```

- Chọn model: task rủi ro cao dùng Opus (`/model opus`), còn lại dùng Sonnet. Bảng rủi ro nằm trong skill `task-workflow`.
- Khi AI dừng ở trạng thái ⛔ hay ⏸, đọc mục "Cần Nhat" trong `docs/progress.md`.
