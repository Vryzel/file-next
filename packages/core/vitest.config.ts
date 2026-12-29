import { defineConfig } from "vitest/config";
import react from "@vitejs/plugin-react";
import path from "node:path";

export default defineConfig({
  plugins: [react()],
  test: {
    name: "core",
    environment: "jsdom",
    setupFiles: ["./tests/setup.ts"],
    include: ["tests/**/*.{test,spec}.{ts,tsx}"],
    // The >8 MiB multipart tests assemble and compare multi-megabyte
    // buffers; locally they finish around 4.4s against the 5s default,
    // which CI's shared runners push over. Keep the assertions, raise
    // only the time bound (same pattern as vitest.integration.config.ts).
    testTimeout: 15_000,
  },
  resolve: {
    alias: {
      "@": path.resolve(__dirname, "./src"),
      "@/ui": path.resolve(__dirname, "./src/ui"),
      "@/lib": path.resolve(__dirname, "./src/lib"),
    },
  },
});
