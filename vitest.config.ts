import { defineConfig } from "vitest/config";
import { resolve } from "node:path";
import tsconfigPaths from "vite-tsconfig-paths";

/**
 * Root Vitest config. Vitest 4 removed `vitest.workspace.ts` and
 * `defineWorkspace`; the workspace is now declared inline via
 * `test.projects` (same shape as the old workspace projects).
 *
 * Projects: root meta tests (pnpm workspace, repo tsconfig),
 * per-package projects (packages/core, packages/headless, packages/cli,
 * packages/ui), and the shadcn registry items (registry/).
 *
 * - meta: node env (shell + config assertions). Uses
 *   `vite-tsconfig-paths` to honor the root tsconfig's `paths`
 *   (file-next → packages/core/src, @vryzel/file-next/server → server, etc.)
 * - core: jsdom + React (the storage / metadata / server library)
 * - headless: jsdom + React (the headless hooks)
 * - cli: node (the @vryzel/file-next-cli binary)
 * - ui: jsdom + React (the file explorer UI)
 * - registry: jsdom + React (the shadcn components + their tests)
 */
export default defineConfig({
  test: {
    projects: [
      {
        test: {
          name: "meta",
          include: ["tests/**/*.{test,spec}.{ts,tsx}"],
          environment: "node",
        },
        plugins: [
          tsconfigPaths({
            projects: [resolve(__dirname, "./tsconfig.json")],
          }),
        ],
      },
      "./packages/core/vitest.config.ts",
      "./packages/headless/vitest.config.ts",
      "./packages/cli/vitest.config.ts",
      "./packages/ui/vitest.config.ts",
      "./registry/vitest.config.ts",
    ],
  },
});