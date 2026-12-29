/**
 * Tests for the `useFileActions` hook.
 *
 * Scenarios (from spec `headless#3` — actions):
 *   - Optimistic update: snapshot before, apply immediately on
 *     success, restore on failure.
 *   - Errors surface as `FileSystemError` AND the file list reverts
 *     to the pre-mutation snapshot.
 *   - Three actions: deleteFile(id), moveFile(id, newParentId),
 *     copyFile(id, newParentId).
 *
 * The actions are mocked via plain `vi.fn()` callbacks that the
 * consumer would normally wrap around server actions.
 */
import { describe, it, expect, vi, beforeEach, type Mock } from "vitest";
import { renderHook, act } from "@testing-library/react";
import {
  useFileActions,
  type CopyFileFn,
  type DeleteFileFn,
  type MoveFileFn,
  type RenameFileFn,
} from "@/use-file-actions";
import { asTenantId, asUserId } from "@vryzel/file-next";
import type { FileNode, FileSystemError } from "@vryzel/file-next";

// ---------------------------------------------------------------------------
// Fixtures
// ---------------------------------------------------------------------------

const baseTimestamp = new Date("2026-06-17T12:00:00Z");

const makeNode = (
  id: string,
  overrides: Partial<FileNode> = {},
): FileNode => ({
  id,
  tenantId: asTenantId("demo"),
  parentId: "root",
  name: `${id}.txt`,
  path: `/${id}.txt`,
  kind: "file",
  size: 100,
  mimeType: "text/plain",
  s3Key: `tenant/${id}.txt`,
  ownerId: asUserId("user-1"),
  metadata: {},
  createdAt: baseTimestamp,
  updatedAt: baseTimestamp,
  deletedAt: null,
  ...overrides,
});

const initialFiles: ReadonlyArray<FileNode> = [
  makeNode("a", { name: "alpha.txt" }),
  makeNode("b", { name: "beta.txt" }),
  makeNode("c", { name: "gamma.txt" }),
];

const okResult = <T,>(value: T) => ({ ok: true as const, value });
const errResult = (error: FileSystemError) => ({ ok: false as const, error });

const networkError = new (class extends Error {
  readonly code = "NetworkError";
  readonly retryable = true;
  constructor() {
    super("boom");
    this.name = "FileSystemError";
  }
})() as unknown as FileSystemError;

// ---------------------------------------------------------------------------
// Hook render helper
// ---------------------------------------------------------------------------

type Actions = {
  deleteFile: Mock<DeleteFileFn>;
  moveFile: Mock<MoveFileFn>;
  copyFile: Mock<CopyFileFn>;
  renameFile: Mock<RenameFileFn>;
};

/** Helper: pull the n-th argument passed to setFiles (which is a FileNode[]). */
const setFilesCall = (
  setFiles: ReturnType<typeof vi.fn>,
  n: number,
): ReadonlyArray<FileNode> =>
  setFiles.mock.calls[n]![0] as ReadonlyArray<FileNode>;

const renderActions = (overrides: Partial<Actions> = {}) => {
  const files = [...initialFiles];
  const setFiles = vi.fn();
  const actions: Actions = {
    deleteFile: vi.fn<DeleteFileFn>(async () => okResult({ id: "x" })),
    moveFile: vi.fn<MoveFileFn>(async () => okResult({ id: "x" })),
    copyFile: vi.fn<CopyFileFn>(async () => okResult({ node: makeNode("x") })),
    renameFile: vi.fn<RenameFileFn>(async () => undefined),
    ...overrides,
  };
  // Destructure the inner `result` so callers can use
  // `result.current` directly (the helper's outer `result` would
  // shadow the RenderHookResult otherwise).
  const { result, rerender, unmount } = renderHook(() =>
    useFileActions({ files, setFiles, actions }),
  );
  return { result, rerender, unmount, files, setFiles, actions };
};

// ---------------------------------------------------------------------------
// Tests
// ---------------------------------------------------------------------------

describe("useFileActions — spec headless#3", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("deleteFile optimistically removes the file and calls the action", async () => {
    const { result, files, setFiles, actions } = renderActions();
    await act(async () => {
      await result.current.deleteFile("a");
    });

    expect(actions.deleteFile).toHaveBeenCalledWith({ id: "a" });
    // Optimistic removal: setFiles called once with the 2 remaining files.
    expect(setFiles).toHaveBeenCalledTimes(1);
    const updated = setFilesCall(setFiles, 0);
    expect(updated.map((f) => f.id)).toEqual(["b", "c"]);
    expect(result.current.isPending).toBe(false);
    expect(result.current.error).toBeNull();
  });

  it("deleteFile restores the snapshot and surfaces the error on failure", async () => {
    const { result, files, setFiles, actions } = renderActions({
      deleteFile: vi.fn<DeleteFileFn>(async () => errResult(networkError)),
    });
    await act(async () => {
      await result.current.deleteFile("a");
    });

    // First setFiles call = optimistic removal (with 2 files).
    // Second setFiles call = rollback to original 3 files.
    expect(setFiles).toHaveBeenCalledTimes(2);
    const rolledBack = setFilesCall(setFiles, 1);
    expect(rolledBack).toBe(files); // strict identity: original array reference
    expect(result.current.isPending).toBe(false);
    expect(result.current.error).toBe(networkError);
  });

  it("moveFile optimistically relocates the node to a new parent", async () => {
    const { result, setFiles, actions } = renderActions({
      moveFile: vi.fn<MoveFileFn>(async () => okResult({ id: "a" })),
    });
    await act(async () => {
      await result.current.moveFile("a", "folder-2");
    });

    expect(actions.moveFile).toHaveBeenCalledWith({
      id: "a",
      newParentId: "folder-2",
    });
    expect(setFiles).toHaveBeenCalledTimes(1);
    const updated = setFilesCall(setFiles, 0);
    const moved = updated.find((f) => f.id === "a");
    expect(moved?.parentId).toBe("folder-2");
  });

  it("moveFile rolls back on failure", async () => {
    const { result, files, setFiles, actions } = renderActions({
      moveFile: vi.fn<MoveFileFn>(async () => errResult(networkError)),
    });
    await act(async () => {
      await result.current.moveFile("a", "folder-2");
    });

    expect(setFiles).toHaveBeenCalledTimes(2);
    const rolledBack = setFilesCall(setFiles, 1);
    expect(rolledBack).toBe(files);
    expect(result.current.error).toBe(networkError);
  });

  it("copyFile creates a sibling node sharing the same s3Key", async () => {
    const newNode = makeNode("a-copy", {
      parentId: "folder-2",
      s3Key: "tenant/a.txt", // same source
    });
    const { result, setFiles, actions } = renderActions({
      copyFile: vi.fn<CopyFileFn>(async () => okResult({ node: newNode })),
    });
    await act(async () => {
      await result.current.copyFile("a", "folder-2");
    });

    expect(actions.copyFile).toHaveBeenCalledWith({
      id: "a",
      newParentId: "folder-2",
    });
    expect(setFiles).toHaveBeenCalledTimes(1);
    const updated = setFilesCall(setFiles, 0);
    expect(updated).toHaveLength(4);
    expect(updated.map((f) => f.id)).toContain("a-copy");
  });

  it("copyFile rolls back on failure", async () => {
    const { result, files, setFiles } = renderActions({
      copyFile: vi.fn<CopyFileFn>(async () => errResult(networkError)),
    });
    await act(async () => {
      await result.current.copyFile("a", "folder-2");
    });

    // copyFile has no optimistic update (we don't know the new id
    // until the server responds), so the rollback is the ONLY
    // setFiles call. Compare against the failure-on-deleteFile test
    // which has 2 calls (optimistic + rollback).
    expect(setFiles).toHaveBeenCalledTimes(1);
    const rolledBack = setFilesCall(setFiles, 0);
    expect(rolledBack).toBe(files);
    expect(result.current.error).toBe(networkError);
  });

  it("renameFile optimistically updates the name and calls the action", async () => {
    const { result, setFiles, actions } = renderActions();
    await act(async () => {
      await result.current.renameFile("a", "renamed.txt");
    });

    expect(actions.renameFile).toHaveBeenCalledWith("a", "renamed.txt");
    expect(setFilesCall(setFiles, 0).find((file) => file.id === "a")?.name).toBe("renamed.txt");
    expect(result.current.error).toBeNull();
  });

  it("renameFile restores the snapshot on failure", async () => {
    const { result, files, setFiles } = renderActions({
      renameFile: vi.fn<RenameFileFn>(async () => Promise.reject(networkError)),
    });
    await act(async () => {
      await result.current.renameFile("a", "renamed.txt");
    });

    expect(setFiles).toHaveBeenCalledTimes(2);
    expect(setFilesCall(setFiles, 1)).toBe(files);
    expect(result.current.error).toBe(networkError);
  });

  it("isPending flips to true during the action and back to false after", async () => {
    let resolveDelete: (value: { ok: true; value: { id: string } }) => void = () => {};
    const { result } = renderActions({
      deleteFile: vi.fn<DeleteFileFn>(
        () =>
          new Promise<{ ok: true; value: { id: string } }>((resolve) => {
            resolveDelete = resolve;
          }),
      ),
    });

    // Start the deletion without awaiting.
    let pending: Promise<void> | undefined;
    act(() => {
      pending = result.current.deleteFile("a");
    });
    // After the synchronous kick-off, isPending is true.
    expect(result.current.isPending).toBe(true);

    // Resolve the action; await the completion.
    await act(async () => {
      resolveDelete(okResult({ id: "a" }));
      await pending;
    });
    expect(result.current.isPending).toBe(false);
  });
});
