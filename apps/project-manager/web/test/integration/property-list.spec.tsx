import { expect, it, vi } from "vitest";
import { page, userEvent } from "vitest/browser";
import { render } from "vitest-browser-react";
import {
  PropertyList,
  PropertyRow,
  PropertySelect,
} from "@/components/thread-ui/property-list/index.js";

const items = [
  { value: "open", label: "Open" },
  { value: "done", label: "Closed" },
];

it("combines read-only and editable properties without adding a card", async () => {
  const change = vi.fn();
  await render(
    <PropertyList aria-label="Properties" className="w-64">
      <PropertyRow label="Owner">{"VeryLongName".repeat(8)}</PropertyRow>
      <PropertySelect
        label="Status"
        value="open"
        items={items}
        onValueChange={change}
      />
    </PropertyList>,
  );
  const list = page.getByRole("region", { name: "Properties" });
  const root = list.element();
  expect(root.closest('[data-slot="card"]')).toBeNull();
  expect(root.querySelector('[data-slot="card"]')).toBeNull();
  expect(root.scrollWidth).toBeLessThanOrEqual(root.clientWidth);
  expect(list.getByRole("term").elements()).toHaveLength(2);
  const status = list.getByRole("combobox", { name: "Status" });
  await expect.element(status).toHaveTextContent("Open");
  await status.click();
  await userEvent.keyboard("{ArrowDown}{Enter}");
  expect(change.mock.calls.map(([value]) => value)).toEqual(["done"]);
});

it("keeps the regular field layout when a selector is used in a form", async () => {
  await render(
    <PropertySelect
      label="Status"
      variant="field"
      value="open"
      items={items}
      onValueChange={vi.fn()}
      disabled
    />,
  );
  const field = page.getByRole("combobox", { name: "Status" });
  await expect.element(field).toBeDisabled();
  expect(field.element().closest('[data-slot="property-row"]')).toBeNull();
  expect(field.element().closest('[data-slot="field"]')).not.toBeNull();
});
