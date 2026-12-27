import { UserRound } from "lucide-react";
import { expect, expectTypeOf, it, vi } from "vitest";
import { page, userEvent } from "vitest/browser";
import { render } from "vitest-browser-react";
import { Switch } from "@/components/thread-ui/switch/index.js";
import { Button } from "@/components/thread-ui/button/index.js";
import {
  List,
  ListItem,
  ListSelect,
} from "@/components/thread-ui/list/index.js";
import type { ListProps } from "@/components/thread-ui/list/index.js";

it.each(["items", "children"])(
  "renders accessible rows with working actions via %s",
  async (source) => {
    const edit = vi.fn();
    const actions = <Button onClick={edit}>Edit</Button>;
    const rows = [
      {
        id: "owner",
        icon: <UserRound />,
        title: "Owner",
        description: "Alex",
        actions,
      },
      { id: "team", title: "Team" },
    ];
    expectTypeOf<{
      items: typeof rows;
      children: string;
    }>().not.toExtend<ListProps>();
    await render(
      source === "items" ? (
        <List aria-label="Members" items={rows} />
      ) : (
        <List aria-label="Members">
          <ListItem icon={<UserRound />} description="Alex" actions={actions}>
            Owner
          </ListItem>
          <ListItem>Team</ListItem>
        </List>
      ),
    );
    const list = page.getByRole("list", { name: "Members" });
    const items = list.getByRole("listitem");
    expect(items.all()).toHaveLength(2);
    await expect.element(items.first().getByText("Owner")).toBeVisible();
    await expect.element(items.first().getByText("Alex")).toBeVisible();
    await expect.element(items.last().getByText("Team")).toBeVisible();
    await items.first().getByRole("button", { name: "Edit" }).click();
    expect(edit).toHaveBeenCalledOnce();
  },
);

it.each([
  [
    "alexandria@example.long-domain-name.test",
    "Manage the owner of this workspace and update their access to existing projects.",
  ],
  [
    "工作区的默认任务负责人",
    "在工作区中为尚未指派的任务选择一位负责人，已指派的任务保持原有负责人。",
  ],
])(
  "limits %s to one line and its description to two without displacing the action",
  async (title, description) => {
    await render(
      <List className="w-72">
        <ListItem
          icon={<UserRound />}
          description={description}
          actions={<Button>Change owner</Button>}
        >
          {title}
        </ListItem>
      </List>,
    );
    const list = page.getByRole("list").element();
    const label = page.getByText(title).element();
    const hint = page.getByText(description).element();
    const lines = (element: Element) =>
      element.getBoundingClientRect().height /
      parseFloat(getComputedStyle(element).lineHeight);
    expect(lines(label)).toBeCloseTo(1);
    expect(label.scrollWidth).toBeGreaterThan(label.clientWidth);
    expect(getComputedStyle(label).textOverflow).toBe("ellipsis");
    expect(lines(hint)).toBeCloseTo(2);
    expect(hint.scrollHeight).toBeGreaterThan(hint.clientHeight);
    expect(list.scrollWidth).toBeLessThanOrEqual(list.clientWidth);
    await expect.element(page.getByRole("button")).toBeVisible();
  },
);

it("keeps an independent switch beside the row title", async () => {
  await render(
    <List className="w-72">
      <ListItem actions={<Switch aria-label="Enable" />}>Automation</ListItem>
    </List>,
  );
  const control = page.getByRole("switch");
  const title = page.getByText("Automation").element().getBoundingClientRect();
  const bounds = control.element().getBoundingClientRect();
  expect(bounds.left).toBeGreaterThanOrEqual(title.right);
  expect(bounds.top).toBeLessThan(title.bottom);
  await control.click();
  await expect.element(control).toBeChecked();
});

it("uses the entire row as one accessible picker and keeps the hint beside the value", async () => {
  const onValueChange = vi.fn();
  const hint = "Assign an owner only if the issue has none.";
  const items = ["Disabled", "Suggest only"].map((value) => ({
    value,
    label: value,
  }));
  await render(
    <List className="w-72">
      <ListSelect
        icon={<UserRound />}
        label="Assignee"
        description={hint}
        items={items}
        value="Suggest only"
        onValueChange={onValueChange}
      />
      <ListSelect label="Project" items={items} value="Disabled" disabled />
    </List>,
  );
  const row = page.getByRole("combobox", { name: "Assignee" });
  await expect.element(row).toHaveAccessibleDescription(hint);
  const description = row.getByText(hint);
  const label = row.getByText("Assignee");
  const value = row.getByText("Suggest only");
  for (const width of [288, 632]) {
    page.getByRole("list").element().style.width = width + "px";
    await expect.element(description).toBeVisible();
    const text = description.element().getBoundingClientRect();
    const title = label.element().getBoundingClientRect();
    const selection = value.element().getBoundingClientRect();
    expect(text.top).toBeGreaterThanOrEqual(title.bottom);
    expect(text.left).toBeCloseTo(title.left);
    expect(text.right).toBeLessThan(selection.left);
    expect(selection.top).toBeLessThan(text.bottom);
    expect(selection.bottom).toBeGreaterThan(title.top);
  }
  await description.click();
  await expect.element(page.getByRole("listbox")).toBeVisible();
  await userEvent.keyboard("{Escape}");
  await expect.element(row).toHaveFocus();
  expect(onValueChange).not.toHaveBeenCalled();
  await userEvent.keyboard("{Enter}");
  await expect
    .element(page.getByRole("option", { name: "Suggest only" }))
    .toHaveFocus();
  await userEvent.keyboard("{ArrowUp}");
  await expect
    .element(page.getByRole("option", { name: "Disabled" }))
    .toHaveFocus();
  await userEvent.keyboard("{Enter}");
  expect(onValueChange.mock.calls.map(([value]) => value)).toEqual([
    "Disabled",
  ]);
  await expect
    .element(page.getByRole("combobox", { name: "Project" }))
    .toBeDisabled();
});
