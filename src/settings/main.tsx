import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { tauriApi } from "./api/client";
import { App } from "./App";
import "./fonts/fonts.css";
import "./settings.css";

const root = document.getElementById("root");
if (root) {
  createRoot(root).render(
    <StrictMode>
      <App api={tauriApi} />
    </StrictMode>,
  );
}
