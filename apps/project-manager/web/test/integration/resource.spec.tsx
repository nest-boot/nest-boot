import { useState } from "react";
import { expect, it, vi } from "vitest";
import { page } from "vitest/browser";
import { ResourceCard } from "@/components/resource-card.js";
import { ResourcePicker } from "@/components/resource-picker.js";
import { ResourceTable } from "@/components/resource-table.js";
import { DataTable } from "@/components/thread-ui/data-table/index.js";
import { useDataView } from "@/hooks/use-data-view.js";
import { renderWithRouter } from "./test-providers.js";

const row = { id: "1", name: "Example" };
const columns = [{ id: "name", header: "Name", listSlot: "title" as const }];
const result = { data: [row], pageInfo: { hasNextPage: false } };

it("keeps the same resource selected after reordering", async () => {
  const open = vi.fn();
  const data = [
    { id: 42, name: "Report" },
    { id: 0, name: "Notes" },
  ];
  function Screen() {
    const [reverse, setReverse] = useState(false);
    const view = useDataView({
      columns,
      request: () => Promise.resolve({ ...result, data }),
    });
    return (
      <>
        <button type="button" onClick={() => setReverse(true)}>
          Reverse
        </button>
        <ResourceTable
          view={{
            ...view,
            tableProps: {
              ...view.tableProps,
              data: reverse ? [...view.data].reverse() : view.data,
            },
          }}
          empty="No documents"
          bulkActions={({ selectedResources }) => (
            <span>
              {selectedResources.map((item) => item.name).join(", ") +
                " selected"}
            </span>
          )}
          onResourceClick={open}
        />
      </>
    );
  }
  await renderWithRouter(() => <Screen />);
  const checks = page.getByRole("checkbox", {
    name: "Select row",
    exact: true,
  });
  await checks.last().click();
  await expect.element(page.getByText("Notes selected")).toBeVisible();
  await page.getByRole("button", { name: "Reverse" }).click();
  await expect.element(checks.first()).toBeChecked();
  await expect.element(checks.last()).not.toBeChecked();
  await page.getByText("Notes", { exact: true }).click();
  expect(open).toHaveBeenLastCalledWith(data[1]);
});

it("submits a bulk action from a standalone table using only selectable resources", async () => {
  const submit = vi.fn(() =>
    Promise.resolve({ id: "job", status: "WAITING" as const }),
  );
  const request = vi.fn(() =>
    Promise.resolve({
      ...result,
      data: [row, { id: "2", name: "Protected" }],
    }),
  );
  function Screen() {
    const view = useDataView({ columns, request });
    return (
      <ResourceTable
        view={view}
        empty="No issues"
        bulkActions={{
          actions: { archive: submit },
          canSelect: (issue) => issue.id === row.id,
        }}
      />
    );
  }
  await renderWithRouter(() => <Screen />);
  await page.getByRole("checkbox", { name: "Select all rows" }).click();
  await page.getByRole("button", { name: "Archive", exact: true }).click();
  await page
    .getByRole("alertdialog", { name: "Archive 1 item?" })
    .getByRole("button", { name: "Archive", exact: true })
    .click();
  await expect
    .element(page.getByText("Bulk operation submitted."))
    .toBeVisible();
  expect(submit).toHaveBeenCalledExactlyOnceWith(
    expect.objectContaining({
      criteria: { filter: { id: { $in: ["1"] } } },
    }),
  );
  await expect.poll(() => request.mock.calls.length).toBe(2);
  await expect
    .element(page.getByRole("group", { name: "Bulk actions" }))
    .not.toBeInTheDocument();
});

it("allows custom row keys on a plain DataTable", async () => {
  const open = vi.fn();
  await renderWithRouter(() => (
    <DataTable
      columns={columns}
      data={[{ name: "Legacy", code: "A" }]}
      getRowId={(item) => item.code}
      onRowClick={open}
    />
  ));
  await page.getByText("Legacy", { exact: true }).click();
  expect(open).toHaveBeenLastCalledWith(expect.objectContaining({ id: "A" }));
});

it("retries a resource page without losing the inline editor draft", async () => {
  const request = vi
    .fn(() => Promise.resolve(result))
    .mockRejectedValueOnce(new Error("Offline"));
  function Screen() {
    const view = useDataView({ columns, request });
    return (
      <>
        <ResourceCard>
          <ResourceTable label="Documents" view={view} empty="No documents" />
        </ResourceCard>
        <input aria-label="Draft" />
      </>
    );
  }
  await renderWithRouter(() => <Screen />);
  const draft = page.getByRole("textbox", { name: "Draft" });
  await draft.fill("Keep this draft");
  await page.getByRole("button", { name: "Retry" }).click();
  await expect.element(page.getByText("Example")).toBeVisible();
  await expect.element(draft).toHaveValue("Keep this draft");
  expect(request).toHaveBeenCalledTimes(2);
});

it("keeps resource card actions and filtered empty results available", async () => {
  function Screen() {
    const view = useDataView({
      columns,
      request: () => Promise.resolve({ ...result, data: [] }),
      search: { placeholder: "Search documents" },
    });
    return (
      <ResourceCard
        title="Documents"
        collapsed={!view.filtered && !view.data.length}
        actions={
          <button
            type="button"
            onClick={() => view.setValue({ ...view.value, query: "missing" })}
          >
            Find document
          </button>
        }
      >
        <ResourceTable view={view} empty="No documents" />
      </ResourceCard>
    );
  }
  await renderWithRouter(() => <Screen />);
  const search = page.getByRole("combobox", { name: "Search documents" });
  await expect.element(search).not.toBeInTheDocument();
  await page.getByRole("button", { name: "Find document" }).click();
  await expect.element(page.getByText("No matching results")).toBeVisible();
  await expect.element(search).toHaveValue("missing");
});

it("confirms the controlled picker value only when requested", async () => {
  const confirm = vi.fn();
  function Screen() {
    const [value, setValue] = useState<string | null>(null);
    return (
      <ResourcePicker
        title="Select document"
        label="Name"
        source={{ request: () => Promise.resolve(result) }}
        getLabel={(item) => item.name}
        empty="No documents"
        mode="single"
        value={value}
        onChange={setValue}
        onCancel={() => setValue(null)}
        onConfirm={() => confirm(value)}
      />
    );
  }
  await renderWithRouter(() => <Screen />);
  const dialog = page.getByRole("dialog", { name: "Select document" });
  const submit = dialog.getByRole("button", { name: "Confirm" });
  await expect.element(submit).toBeDisabled();
  await dialog.getByRole("radio", { name: "Example" }).click();
  await expect.element(submit).toBeEnabled();
  expect(confirm).not.toHaveBeenCalled();
  await submit.click();
  expect(confirm).toHaveBeenCalledWith("1");
});

it("reports controlled page edits without changing the owner's selection", async () => {
  const change = vi.fn();
  const data = [
    { code: "A", name: "Accepted" },
    { code: "B", name: "Draft" },
  ];
  function Screen() {
    const [ids, setIds] = useState(["A", "off-page"]);
    return (
      <>
        <button type="button" onClick={() => setIds(["B"])}>
          Replace selection
        </button>
        <DataTable
          data={data}
          columns={columns}
          getRowId={(item) => item.code}
          selectedRowIds={ids}
          getRowSelectionLabel={(item) => item.name}
          onRowSelectionChange={change}
        />
      </>
    );
  }
  await renderWithRouter(() => <Screen />);
  const accepted = page.getByRole("checkbox", { name: "Accepted" });
  const draft = page.getByRole("checkbox", { name: "Draft" });
  await expect.element(accepted).toBeChecked();
  expect(change).not.toHaveBeenCalled();
  await draft.click();
  expect(change).toHaveBeenCalledExactlyOnceWith(data);
  await expect.element(draft).not.toBeChecked();
  await page.getByRole("button", { name: "Replace selection" }).click();
  await expect.element(accepted).not.toBeChecked();
  await expect.element(draft).toBeChecked();
  expect(change).toHaveBeenCalledTimes(1);
});

it("keeps off-page choices when selecting and clearing the visible picker page", async () => {
  const change = vi.fn();
  const pending = { id: "2", name: "Draft" };
  const data = [row, pending];
  function Screen() {
    const [value, setValue] = useState(["off-page"]);
    return (
      <ResourcePicker
        title="Select documents"
        label="Name"
        source={{ request: () => Promise.resolve({ ...result, data }) }}
        getLabel={(item) => item.name}
        empty="No documents"
        mode="multiple"
        value={value}
        appliedIds={["1"]}
        onChange={(ids, resources) => {
          change(ids, resources);
          setValue(ids);
        }}
        onCancel={() => setValue([])}
        onConfirm={vi.fn()}
      />
    );
  }
  await renderWithRouter(() => <Screen />);
  const all = page.getByRole("checkbox", { name: "Select all rows" });
  const applied = page.getByRole("checkbox", { name: "Example" });
  await expect.element(applied).toBeDisabled();
  await expect.element(applied).toBeChecked();
  await page.getByText("Example", { exact: true }).click();
  expect(change).not.toHaveBeenCalled();
  await all.click();
  expect(change).toHaveBeenCalledExactlyOnceWith(["off-page", "2"], [pending]);
  await expect.element(all).toBeChecked();
  await all.click();
  expect(change).toHaveBeenLastCalledWith(["off-page"], []);
  await expect.element(applied).toBeChecked();
});
