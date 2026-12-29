// @vitest-environment jsdom
import { act, cleanup, renderHook, waitFor } from "@testing-library/react";
import { Subject } from "rxjs";
import { afterEach, expect, it, vi } from "vitest";
import { fileSearchSchema } from "@/schemas/file-search-schema.js";
import { triageSearchSchema } from "@/schemas/triage-search-schema.js";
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
const savedViewId = "6d84d89e-105f-4660-93bf-e4d262930029";
vi.mock("./use-workspace-views.js", () => ({
  useWorkspaceViews: () => ({
    views: {
      items: [{ id: savedViewId, value: { query: "Release", filter: {} } }],
    },
  }),
}));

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

it("keeps a cleared file filter empty even with the used preset selected", async () => {
  const navigate = vi.fn();
  const { result } = renderHook(() =>
    useWorkspaceDataView({
      ...options,
      resource: "WORKSPACE_FILE",
      route: {
        options: { validateSearch: fileSearchSchema },
        useSearch: () => fileSearchSchema.parse({ viewId: "used" }),
        useNavigate: () => navigate,
      },
      request: () => Promise.resolve(page),
    }),
  );
  expect(result.current.value.filter).toEqual({ used: { $eq: true } });
  act(() => result.current.setValue({ ...result.current.value, filter: {} }));
  expect(result.current.value.filter).toEqual({});
  expect(navigate).toHaveBeenCalledWith({
    replace: true,
    search: expect.objectContaining({ viewId: "used", filter: {} }),
  });
  await waitFor(() => expect(result.current.loading).toBe(false));
});

it("replaces the active triage query on a queue change, refresh and unmount", async () => {
  const streams: Array<Subject<typeof page & { meta: number }>> = [];
  const request = vi.fn(() => {
    const stream = new Subject<typeof page & { meta: number }>();
    streams.push(stream);
    return stream;
  });
  const { result, unmount } = renderHook(() =>
    useWorkspaceDataView({
      ...options,
      resource: "TRIAGE",
      request,
      route: {
        options: { validateSearch: triageSearchSchema },
        useSearch: () => triageSearchSchema.parse({}),
        useNavigate: () => vi.fn(),
      },
    }),
  );
  act(() => streams[0].next({ ...page, meta: 1 }));
  act(() =>
    streams[0].next({ ...page, meta: 2, edges: [{ node: { id: "updated" } }] }),
  );
  expect(result.current.meta).toBe(2);
  expect(result.current.tableProps.data).toEqual([{ id: "updated" }]);
  expect(request).toHaveBeenCalledTimes(1);
  act(() =>
    result.current.setValue({
      ...result.current.value,
      filter: { snoozed: true },
    }),
  );
  expect(streams[0].observed).toBe(false);
  expect(streams[1].observed).toBe(true);
  expect(result.current.loading).toBe(true);
  act(() => streams[1].next({ ...page, meta: 3 }));
  await act(async () => {
    const refresh = result.current.refresh();
    streams[2].next({ ...page, meta: 4 });
    await refresh;
  });
  expect(streams[1].observed).toBe(false);
  expect(result.current.meta).toBe(4);
  expect(streams[2].observed).toBe(true);
  unmount();
  expect(streams[2].observed).toBe(false);
});

it("uses effective search criteria for a cross-page action and omits the cursor", async () => {
  const { result } = renderHook(() =>
    useWorkspaceDataView({
      ...options,
      route: {
        ...options.route,
        useSearch: () =>
          projectSearchSchema.parse({ viewId: "archive", query: "Release" }),
      },
      request: () => Promise.resolve(page),
    }),
  );
  await waitFor(() => expect(result.current.loading).toBe(false));
  expect(result.current.matching.variables).toEqual({
    query: "Release",
    filter: { archived_at: { $ne: null } },
  });
});

it.each([
  ["Release", { customViewId: savedViewId }],
  ["Launch", { query: "Launch", filter: {} }],
] as const)(
  "submits the saved view only while its criteria match %s",
  async (query, variables) => {
    const { result } = renderHook(() =>
      useWorkspaceDataView({
        ...options,
        route: {
          ...options.route,
          useSearch: () =>
            projectSearchSchema.parse({ viewId: savedViewId, query }),
        },
        request: () => Promise.resolve(page),
      }),
    );
    await waitFor(() => expect(result.current.loading).toBe(false));
    expect(result.current.matching.variables).toEqual(variables);
  },
);
