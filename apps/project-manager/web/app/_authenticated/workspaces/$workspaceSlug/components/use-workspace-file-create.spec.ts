// @vitest-environment jsdom
import { act, cleanup, renderHook } from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";

import { useWorkspaceFileCreate } from "./use-workspace-file-create";

const { upload, submit, query } = vi.hoisted(() => ({
  upload: vi.fn(),
  submit: vi.fn(),
  query: vi.fn(),
}));
vi.mock("@/lib/use-temporary-file-upload", () => ({
  useTemporaryFileUpload: () => upload,
}));
vi.mock("@apollo/client/react", () => ({
  useApolloClient: () => ({ query }),
  useMutation: () => [submit],
}));
vi.mock("../contexts/selected-workspace-context", () => ({
  useSelectedWorkspaceContext: () => ({ slug: "example" }),
}));

const source = new File(["hello"], "example.txt");
beforeEach(() => {
  upload.mockResolvedValue("https://example.org/tmp/file");
  submit.mockResolvedValue({
    data: { workspaceFileCreate: { id: "accepted-id" } },
  });
});
afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.resetAllMocks();
});

it.each(["network", "timeout"])(
  "resumes an accepted import after a %s interruption",
  async (reason) => {
    vi.useFakeTimers();
    const { result } = renderHook(() => useWorkspaceFileCreate());
    if (reason === "network") query.mockRejectedValueOnce(new Error("offline"));
    else
      query.mockResolvedValue({
        data: {
          currentWorkspace: {
            id: "ws",
            file: { status: "PENDING", url: null },
          },
        },
      });

    await act(async () => {
      const interrupted = expect(
        result.current.workspaceFileCreate(source),
      ).rejects.toThrow();
      await vi.advanceTimersByTimeAsync(30_000);
      await interrupted;
    });
    expect(result.current.pendingFile?.id).toBe("accepted-id");
    const checks = query.mock.calls.length;
    await vi.advanceTimersByTimeAsync(60_000);
    expect(query).toHaveBeenCalledTimes(checks);

    query.mockResolvedValue({
      data: {
        currentWorkspace: {
          id: "ws",
          file: { status: "READY", url: "/files/ready" },
        },
      },
    });
    await act(async () => {
      await expect(result.current.workspaceFileCreate()).resolves.toEqual({
        id: "accepted-id",
        filename: source.name,
        url: "/files/ready",
      });
    });
    expect(query).toHaveBeenLastCalledWith(
      expect.objectContaining({
        variables: { id: "accepted-id" },
      }),
    );
    expect(result.current.pendingFile).toBeNull();
    expect(upload).toHaveBeenCalledTimes(1);
    expect(submit).toHaveBeenCalledTimes(1);
  },
);

it("allows a fresh submission after a confirmed failure", async () => {
  query.mockResolvedValue({
    data: {
      currentWorkspace: { id: "ws", file: { status: "FAILED", url: null } },
    },
  });
  const { result } = renderHook(() => useWorkspaceFileCreate());
  await act(async () => {
    await expect(result.current.workspaceFileCreate(source)).rejects.toThrow(
      "File import failed",
    );
  });
  expect(result.current.pendingFile).toBeNull();
});
