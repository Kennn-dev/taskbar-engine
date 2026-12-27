// Bản phát hành không kèm cửa sổ cmd; bản debug vẫn giữ để xem lỗi trong terminal.
#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

fn main() {
    taskbar_decor_lib::run()
}
