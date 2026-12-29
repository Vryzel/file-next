# Changelog

## 0.6.4 — 2026-12-29

- Security dependency sweep: the audit tree goes from 106 advisories (6 critical, 37 high) to zero. `next` moves to 15.5.31, the dev toolchain to `vitest` 4.1.12, `vite` 7, `jsdom` 31 and `@vitejs/plugin-react` 5, and `pnpm` overrides pin patched transitives — including `sharp` 0.35.6, whose libvips/libheif/librsvg fixes matter because `next/image` renders user uploads. No runtime API changes.

## 0.6.3 — 2026-11-08

- PDF preview always fetches the file and shows it as a blob. A direct frame of a remote PDF is what Chrome downloads, or paints as a blank white viewer.

## 0.6.2 — 2026-11-07

- PDF preview keeps the iframe full size under the spinner. A 1px hidden frame made Chrome download a cross-origin PDF and left the spinner up.

## 0.6.1 — 2026-11-07

- PDF preview no longer sandboxes the frame. Chrome blocks its own viewer in every sandboxed iframe, including `allow-scripts`.
- A same-origin PDF is fetched and shown as an `application/pdf` blob, so a host nonce CSP cannot run a mislabeled HTML file. Text previews stay sandboxed.
- The lightbox shows a spinner until the preview is ready.

## 0.6.0 — 2026-10-24

- Multi-select toast includes Clear selection, so a selection can be dropped without clicking each row. Uses the existing `clearSelection` label.

## 0.5.3 — 2026-10-17

- `drizzle-orm` bumped to 0.45.4 for [GHSA-gpj5-g38j-94v9](https://github.com/advisories/GHSA-gpj5-g38j-94v9) — SQL injection via improperly escaped SQL identifiers. Only the table schemas use drizzle; the stores write raw SQL, so nothing else changed.

## 0.5.2 — 2026-10-17

- Opening a folder shows a loading layer over the previous listing instead of looking unresponsive. Stale rows are dimmed and cannot be clicked while the next listing loads.
- Re-opening the folder that is already loading is ignored, so breadcrumbs and the URL cannot double up.
- `@vryzel/file-next-ui` accepts `itemLocks`, a per-item callback that disables just rename and delete (context menu, F2, Delete, selection toast). `protectedIds` also greys out preview and download, which is why locks are separate.

## 0.5.1 — 2026-10-06

- FileExplorer no longer lists the folder and probes trash twice on mount when `refreshKey` is already set. A later change of that key still reloads.

## 0.5.0 — 2026-10-05

- Explorer list and grid virtualize the visible window. The next page loads as you scroll; the full-width Load more button is gone.
- Upload queue scrolls the full list, follows the file currently uploading, and shows byte-weighted total progress. Cancel stops the active upload and drops the rest of the queue. Each row can be removed.
- A same-folder upload whose name is already taken is stored as `name (1).ext` instead of failing. Folder create, move, and rename still conflict.
- File preview opens as a lightbox. Images zoom with the controls, the wheel, or a double-click. PDF, text, video, and audio use the same full-screen frame, without a dialog card.
- Signed downloads are `attachment`. `inline` is kept only for preview types that do not execute as a page. HTML and SVG stay attachments.
- `@vryzel/file-next-ui` depends on `@tanstack/react-virtual`.

## 0.4.5 — 2026-09-03

- UI/headless npm listings say they require `@vryzel/file-next`. Install commands include the peers.
- Example tenant id is `demo`, not `acme`.

## 0.4.4 — 2026-09-03

- Package READMEs and the repo README link the [live demo](https://file-next-test-production.up.railway.app).

## 0.4.3 — 2026-09-03

- Share links are `/api/share/{token}` on the app origin. `createShareRouteHandler` streams the object so the URL never exposes the bucket or key.
- Rename and new folder are inline (Finder-style). Enter or blur saves; Escape cancels. New folder defaults to `New folder`.

## 0.4.2 — 2026-09-03

- `purgeNode`: hard-delete from trash (metadata + leftover S3 keys).
- SQLite FTS: do not FTS-delete already-tombstoned rows (`SQLITE_CORRUPT_VTAB`). Schema v4 rebuilds the index.
- FileExplorer hides “Delete forever” unless `actions.purgeNode` is passed.

## 0.4.1 — 2026-09-02

- Package READMEs: copy-paste use cases for core, headless, UI, and CLI.

## 0.4.0 — 2026-09-02

- `@vryzel/file-next-ui`: default `FileExplorer` (quote-grade) plus composable pieces, Tailwind `className`, optional labels.

## 0.3.1 — 2026-09-02

- Honest public docs: 6 hooks, 13 registry items, no mixed bash/TS snippet.
- Package READMEs for `@vryzel/file-next`, `-headless`, and `-cli`.
- `_resetFileSystemForTests` is no longer part of the public export.
- Postgres tests skip when the server is unreachable.
- CLI `--version` reports `0.3.1`.

## 0.3.0

Published to GitHub Packages as `@vryzel/file-next`, `@vryzel/file-next-headless`, `@vryzel/file-next-cli`.
