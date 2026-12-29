// @vitest-environment jsdom
import { act, cleanup, renderHook, waitFor } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import { useDataView } from "./use-data-view.js";
import type { DataViewPage, DataViewRequest } from "./use-data-view.js";

afterEach(cleanup);

function page(name: string) {
  return {
    data: [{ name }],
    pageInfo: { hasNextPage: true, endCursor: "next" },
  };
}
const columns = [
  { id: "name", listSlot: "title" as const },
  { id: "status", header: "Status" },
  { id: "date", header: "Date" },
  { id: "private", hidden: true },
];
const count = { count: 50, precision: "AT_LEAST" as const };

it("changes columns locally, resets pagination on sort, and counts only matching records", async () => {
  const request = vi.fn(({ after }: DataViewRequest) =>
    Promise.resolve(page(after ?? "first")),
  );
  const requestCount = vi.fn(() => Promise.resolve(count));
  const { result } = renderHook(() =>
    useDataView({ columns, request, requestCount, pageSize: 10 }),
  );
  await waitFor(() => expect(result.current.count).toEqual(count));
  act(() => result.current.pagination?.onNextPage());
  await waitFor(() => expect(result.current.data).toEqual([{ name: "next" }]));
  const controls = result.current.filterProps.columns;
  if (!controls) throw new Error("Missing column controls");
  act(() => controls.onReorder?.("date", "status"));
  expect(result.current.tableProps.columns.map(({ id }) => id)).toEqual([
    "name",
    "date",
    "status",
  ]);
  act(() => result.current.setValue({ ...result.current.value, columns: [] }));
  expect(result.current.tableProps.columns).toEqual([columns[0]]);
  expect(result.current.pagination?.hasPreviousPage).toBe(true);
  expect(request).toHaveBeenCalledTimes(2);
  act(() =>
    result.current.filterProps.onChange?.({
      ...result.current.value,
      orderBy: { field: "DATE", direction: "DESC" },
    }),
  );
  await waitFor(() => expect(result.current.data).toEqual([{ name: "first" }]));
  expect(request).toHaveBeenLastCalledWith(
    expect.objectContaining({
      first: 10,
      after: null,
      orderBy: { field: "DATE", direction: "DESC" },
    }),
  );
  expect(requestCount).toHaveBeenCalledTimes(1);
  act(() =>
    result.current.setValue({ ...result.current.value, query: "filter" }),
  );
  await waitFor(() => expect(requestCount).toHaveBeenCalledTimes(2));
  act(() => result.current.reset());
  await waitFor(() => expect(result.current.loading).toBe(false));
  expect(result.current.visibleColumns).toEqual(["status", "date"]);
  expect(result.current.value.query).toBe("");
});

it("ignores late results after a search or workspace change and aborts on unmount", async () => {
  type Page = DataViewPage<{ name: string }>;
  let finish!: (value: Page) => void;
  const pending = new Promise<Page>((resolve) => {
    finish = resolve;
  });
  const request = vi.fn(({ query }: DataViewRequest) =>
    query ? Promise.resolve(page(query)) : pending,
  );
  const { result, rerender, unmount } = renderHook(
    (scopeKey: string) => useDataView({ columns, request, scopeKey }),
    { initialProps: "one" },
  );
  act(() => result.current.setValue({ filter: {}, query: "new" }));
  await waitFor(() => expect(result.current.data[0]?.name).toBe("new"));
  expect(request.mock.calls[0][0].signal.aborted).toBe(true);
  await act(async () => {
    finish(page("stale"));
    await pending;
  });
  expect(result.current.data[0].name).toBe("new");
  rerender("two");
  await waitFor(() => expect(request).toHaveBeenCalledTimes(3));
  unmount();
  expect(request.mock.calls[2][0].signal.aborted).toBe(true);
});

it("retries the failed count independently and refreshes page one exactly once", async () => {
  const request = vi.fn(({ after }: DataViewRequest) =>
    Promise.resolve(page(after ?? "first")),
  );
  const requestCount = vi
    .fn(() => Promise.resolve(count))
    .mockRejectedValueOnce(new Error("count"));
  const { result } = renderHook(() =>
    useDataView({ columns, request, requestCount }),
  );
  await waitFor(() => expect(result.current.countError?.message).toBe("count"));
  expect(result.current.data).toEqual([{ name: "first" }]);
  await act(() => result.current.retryCount());
  expect(result.current.count).toEqual(count);
  expect(request).toHaveBeenCalledTimes(1);
  act(() => result.current.pagination?.onNextPage());
  await waitFor(() => expect(result.current.data[0]?.name).toBe("next"));
  await act(() => result.current.refresh({ firstPage: true }));
  expect(result.current.data[0].name).toBe("first");
  expect(request.mock.calls.map(([input]) => input.after)).toEqual([
    null,
    "next",
    null,
  ]);
  expect(requestCount).toHaveBeenCalledTimes(3);
});

it("retains rows and their count only while refreshing the same scope", async () => {
  type Page = DataViewPage<{ name: string }>;
  let finish!: (data: Page) => void;
  const delayed = new Promise<Page>((resolve) => {
    finish = resolve;
  });
  const request = ({ query }: DataViewRequest) =>
    query ? delayed : Promise.resolve(page("original"));
  const { result, rerender } = renderHook(
    (scopeKey: string) =>
      useDataView({
        columns,
        scopeKey,
        request,
        requestCount: ({ query }) =>
          Promise.resolve({ ...count, count: query ? 1 : 2 }),
      }),
    { initialProps: "one" },
  );
  expect(result.current.initialLoading).toBe(true);
  await waitFor(() => expect(result.current.count?.count).toBe(2));
  act(() => result.current.setValue({ filter: {}, query: "next" }));
  await waitFor(() => expect(result.current.countLoading).toBe(false));
  expect(result.current.filterProps.loading).toBe(true);
  expect(result.current.initialLoading).toBe(false);
  expect(result.current.count?.count).toBe(2);
  expect(result.current.tableProps.data).toEqual([{ name: "original" }]);
  expect(result.current.pagination?.hasNextPage).toBe(false);
  rerender("two");
  expect(result.current.initialLoading).toBe(true);
  expect(result.current.tableProps.data).toEqual([]);
  expect(result.current.count).toBeUndefined();
  await act(async () => {
    finish(page("updated"));
    await delayed;
  });
  expect(result.current.data).toEqual([{ name: "updated" }]);
  expect(result.current.count?.count).toBe(1);
});
