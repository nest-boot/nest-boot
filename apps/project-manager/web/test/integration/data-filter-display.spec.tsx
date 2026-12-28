import { useState } from "react";
import { expect, it, vi } from "vitest";
import { page, userEvent } from "vitest/browser";
import { render } from "vitest-browser-react";
import { AppProvider } from "@/components/thread-ui/app-provider/index.js";
import { DataFilter } from "@/components/thread-ui/data-filter/index.js";
import { ensureTestI18n } from "./test-providers.js";
import type { DataFilterProps } from "@/components/thread-ui/data-filter/index.js";

const sort = {
  options: [
    {
      field: "title",
      fieldLabel: "Title",
      direction: "ASC" as const,
      directionLabel: "Ascending",
    },
  ],
};
const columns = (onChange: (visible: boolean) => void) => ({
  items: [{ id: "owner", label: "Owner", visible: true, onChange }],
});

async function show(props: Omit<DataFilterProps, "filters">) {
  await render(
    <AppProvider i18n={await ensureTestI18n()}>
      <DataFilter filters={[]} search={false} {...props} />
    </AppProvider>,
  );
}

async function openSingle(name: string) {
  await page.getByRole("button", { name, exact: true }).click();
  await expect.element(page.getByRole("tablist")).not.toBeInTheDocument();
}

it("omits the display button for empty configurations", async () => {
  await show({
    sort: { options: [] },
    columns: { items: [] },
  });
  await expect.element(page.getByRole("button")).not.toBeInTheDocument();
});

it("updates the filter value from a standalone sort panel", async () => {
  const onChange = vi.fn();
  await show({ sort, onChange });
  await openSingle("Sort");
  await page.getByRole("radio", { name: "Title" }).click();
  expect(onChange).toHaveBeenCalledWith(
    expect.objectContaining({
      orderBy: { field: "title", direction: "ASC" },
    }),
  );
  await userEvent.keyboard("{Escape}");
});

it("shows columns without sort", async () => {
  const onChange = vi.fn();
  await show({ columns: columns(onChange) });
  await openSingle("Columns");
  await page.getByRole("checkbox", { name: "Owner" }).click();
  expect(onChange).toHaveBeenCalledWith(false);
  await userEvent.keyboard("{Escape}");
});

it("keeps column visibility separate from saved filters when sorting is available", async () => {
  const onChange = vi.fn();
  const onColumn = vi.fn();
  const view = { id: "all", name: "All", value: { query: "", filter: {} } };
  await show({
    views: { items: [view], selectedId: view.id, onSelect: vi.fn() },
    sort,
    columns: columns(onColumn),
    onChange,
  });
  await page.getByRole("button", { name: "Display options" }).click();
  await expect
    .element(page.getByRole("tab", { name: "Sort" }))
    .toHaveAttribute("aria-selected", "true");
  await page.getByRole("tab", { name: "Columns" }).click();
  await page.getByRole("checkbox", { name: "Owner" }).click();
  await userEvent.keyboard("{Escape}");
  expect(onColumn).toHaveBeenCalledWith(false);
  expect(onChange).not.toHaveBeenCalled();
  await expect
    .element(page.getByRole("button", { name: "Reset view" }))
    .not.toBeInTheDocument();
});

it("clears the unsaved state when a preset returns to its default columns", async () => {
  const preset = { id: "all", name: "All", value: { query: "", filter: {} } };
  function Example() {
    const [visible, setVisible] = useState(true);
    return (
      <DataFilter
        filters={[]}
        search={false}
        columns={{
          defaultValue: ["owner"],
          items: [
            { id: "owner", label: "Owner", visible, onChange: setVisible },
          ],
        }}
        value={{ ...preset.value, columns: visible ? ["owner"] : [] }}
        views={{
          presets: [preset],
          items: [],
          selectedId: preset.id,
          onSelect: vi.fn(),
        }}
      />
    );
  }
  await render(
    <AppProvider i18n={await ensureTestI18n()}>
      <Example />
    </AppProvider>,
  );
  const reset = page.getByRole("button", { name: "Reset view" });
  await expect.element(reset).not.toBeInTheDocument();
  for (const visible of [false, true]) {
    await openSingle("Columns");
    await page.getByRole("checkbox", { name: "Owner" }).click();
    await userEvent.keyboard("{Escape}");
    if (visible) await expect.element(reset).not.toBeInTheDocument();
    else await expect.element(reset).toBeVisible();
  }
});
