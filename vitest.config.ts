import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    include: ["src/**/*.test.ts", "src/**/*.test.tsx", "plugins/tests/**/*.test.js"],
    environment: "node",
    // Test plugin mô phỏng nhiều phút hoạt động: máy Windows của GitHub chậm, mất 6–7 giây.
    testTimeout: 30_000,
  },
});
