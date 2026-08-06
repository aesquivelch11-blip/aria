import react from "@vitejs/plugin-react";
import { configDefaults, defineConfig } from "vitest/config";

export default defineConfig({
  plugins: [react()],
  test: {
    environment: "jsdom",
    globals: true,
    setupFiles: ["./src/test/setup.ts"],
    env: {
      NODE_ENV: "test",
    },
    // scripts/*.test.mjs use node:test (run via `node --test`), not Vitest.
    exclude: [...configDefaults.exclude, "scripts/**"],
  },
});
