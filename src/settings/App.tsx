// Cửa sổ cài đặt. M1 chỉ có tab Cảnh tối giản; các tab khác tới M2.
import { tauriScenesApi } from "./api/client";
import { ScenesTab } from "./features/scenes/ScenesTab";

export function App() {
  return (
    <main>
      <ScenesTab api={tauriScenesApi} />
    </main>
  );
}
