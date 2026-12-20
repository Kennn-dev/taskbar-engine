// Overlay: nơi chạy các iframe plugin. Task 7 thêm RuntimeManager, Task 8 nối với Rust.
import { OVERLAY_READY } from "./constants";

document.getElementById("stage")?.setAttribute("data-state", OVERLAY_READY);
