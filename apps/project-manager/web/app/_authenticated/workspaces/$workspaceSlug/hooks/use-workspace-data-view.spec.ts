// @vitest-environment jsdom
import { act, cleanup, renderHook, waitFor } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import { projectSearchSchema } from "@/schemas/project-search-schema.js";
import { useWorkspaceDataView } from "./use-workspace-data-view.js";

vi.mock("@apollo/client/react", () => ({ useApolloClient: () => ({}) }));
vi.mock("@/app/_authenticated/contexts/auth-user-context.js", () => ({
  useAuthUserContext: () => ({ id: "user" }),
}));
vi.mock("../contexts/selected-workspace-context.js", () => ({
  useSelectedWorkspaceContext: () => ({ id: "workspace", slug: "example" }),
}));
vi.mock("@/contexts/ability-context.js", () => ({
  useAbility: () => ({ can: () => false }),
}));
vi.mock("../components/label-view.js", () => ({ useLabelView: () => ({}) }));
vi.mock("./use-workspace-views.js", () => ({ useWorkspaceViews: () => ({}) }));

afterEach(() => {
  cleanup();
  sessionStorage.clear();
});

const options = {
  resource: "PROJECT" as const,
  route: {
    options: { validateSearch: projectSearchSchema },
    useSearch: () => projectSearchSchema.parse({}),
    useNavigate: () => vi.fn(),
  },
  filters: [],
  getColumns: () => [],
};
const page = {
  edges: [{ node: { id: "project" } }],
  pageInfo: { hasNextPage: false },
};

it("reads the route and replaces its search with validated list changes", async () => {
  const navigate = vi.fn();
  const onSearchChange = vi.fn();
  const route = {
    ...options.route,
    useSearch: () =>
      projectSearchSchema.parse({ viewId: "archive", query: "old" }),
    useNavigate: () => navigate,
  };
  const { result, rerender } = renderHook(() =>
    useWorkspaceDataView({
      ...options,
      route,
      onSearchChange,
      request: () => Promise.resolve(page),
    }),
  );
  expect(result.current.scope).toBe("archive");
  expect(result.current.value.query).toBe("old");
  act(() =>
    result.current.setValue({
      ...result.current.value,
      query: "  new  ",
      columns: ["description", "unknown", "description"],
    }),
  );
  expect(navigate).toHaveBeenCalledWith({
    replace: true,
    search: projectSearchSchema.parse({
      viewId: "archive",
      query: "new",
      columns: ["description"],
    }),
  });
  expect(result.current.value.query).toBe("new");

  route.useSearch = () => projectSearchSchema.parse({ viewId: "trash" });
  rerender();
  expect(result.current.scope).toBe("trash");
  expect(result.current.value.query).toBe("");
  expect(navigate).toHaveBeenCalledTimes(1);
  expect(onSearchChange).toHaveBeenCalledTimes(1);
  await waitFor(() => expect(result.current.loading).toBe(false));
});

it("loads and refreshes rows without a count request or total", async () => {
  const request = vi.fn(() => Promise.resolve(page));
  const { result } = renderHook(() =>
    useWorkspaceDataView({ ...options, request }),
  );
  expect(result.current.countLoading).toBe(false);
  await waitFor(() => expect(result.current.data).toEqual([{ id: "project" }]));
  await act(() => result.current.refresh());
  expect(request).toHaveBeenCalledTimes(2);
  expect(result.current.count).toBeUndefined();
  expect(result.current.tableProps.summary).toBeUndefined();
  expect(result.current.countError).toBeUndefined();
});

it("forwards the count returned by the workspace connection", async () => {
  const count = { count: 10, precision: "AT_LEAST" as const };
  const { result } = renderHook(() =>
    useWorkspaceDataView({
      ...options,
      request: () => Promise.resolve({ ...page, count }),
    }),
  );
  await waitFor(() => expect(result.current.count).toEqual(count));
  expect(result.current.tableProps.summary).toBeDefined();
  expect(result.current.countError).toBeUndefined();
});

it("keeps an independent count across pages and refreshes it on demand", async () => {
  const requestCount = vi.fn(() =>
    Promise.resolve({ count: 2, precision: "EXACT" as const }),
  );
  const { result } = renderHook(() =>
    useWorkspaceDataView({
      ...options,
      requestCount,
      request: (_, { variables: { after } }) =>
        Promise.resolve({
          edges: [{ node: { id: after ?? "first" } }],
          pageInfo: { hasNextPage: !after, endCursor: "second" },
        }),
    }),
  );
  await waitFor(() =>
    expect(result.current.pagination?.hasNextPage).toBe(true),
  );
  act(() => result.current.pagination?.onNextPage());
  await waitFor(() => expect(result.current.data).toEqual([{ id: "second" }]));
  expect(result.current.count?.count).toBe(2);
  expect(requestCount).toHaveBeenCalledTimes(1);
  await act(() => result.current.refresh());
  expect(requestCount).toHaveBeenCalledTimes(2);
});
