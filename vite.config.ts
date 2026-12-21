import { defineConfig } from "vite";

// Hai trang: overlay (đè lên taskbar) và settings. Tauri mở chúng theo đường dẫn
// src/overlay/index.html và src/settings/index.html (xem tauri.conf.json).
export default defineConfig({
  clearScreen: false,
  server: { port: 1420, strictPort: true },
  envPrefix: ["VITE_", "TAURI_ENV_"],
  build: {
    target: "es2022",
    outDir: "dist",
    emptyOutDir: true,
    rollupOptions: {
      input: {
        overlay: "src/overlay/index.html",
        settings: "src/settings/index.html",
      },
    },
  },
});
