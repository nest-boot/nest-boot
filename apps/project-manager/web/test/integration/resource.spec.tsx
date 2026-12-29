import { useState } from "react";
import { expect, it, vi } from "vitest";
import { page } from "vitest/browser";
import { ResourceCard } from "@/components/resource-card.js";
import { ResourcePage } from "@/components/resource-page.js";
import { ResourcePicker } from "@/components/resource-picker.js";
import { useDataView } from "@/hooks/use-data-view.js";
import { renderWithRouter } from "./test-providers.js";

const row = { id: "1", name: "Example" };
const columns = [{ id: "name", header: "Name", listSlot: "title" as const }];
const result = { data: [row], pageInfo: { hasNextPage: false } };

it("retries a resource page without losing the inline editor draft", async () => {
  const request = vi
    .fn(() => Promise.resolve(result))
    .mockRejectedValueOnce(new Error("Offline"));
  function Screen() {
    const view = useDataView({ columns, request });
    return (
      <ResourcePage title="Documents" view={view} empty="No documents">
        <input aria-label="Draft" />
      </ResourcePage>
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
        view={view}
        empty="No documents"
        hideWhenEmpty
        actions={
          <button
            type="button"
            onClick={() => view.setValue({ ...view.value, query: "missing" })}
          >
            Find document
          </button>
        }
      />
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
