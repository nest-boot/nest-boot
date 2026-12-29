import { UserRound } from "lucide-react";
import { expect, expectTypeOf, it, vi } from "vitest";
import { page, userEvent } from "vitest/browser";
import { render } from "vitest-browser-react";
import { Card, CardContent } from "@/components/thread-ui/card/index.js";
import { Switch } from "@/components/thread-ui/switch/index.js";
import { Button } from "@/components/thread-ui/button/index.js";
import {
  List,
  ListItem,
  ListItemValue,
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
    await expect.element(list).toHaveAttribute("data-slot", "list");
    expect(list.element().closest('[data-slot="card"]')).toBeNull();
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
  "truncates %s and its description to one line each without displacing the action",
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
    for (const text of [label, hint]) {
      expect(lines(text)).toBeCloseTo(1);
      expect(text.scrollWidth).toBeGreaterThan(text.clientWidth);
      expect(getComputedStyle(text).textOverflow).toBe("ellipsis");
    }
    expect(list.scrollWidth).toBeLessThanOrEqual(list.clientWidth);
    await expect.element(page.getByRole("button")).toBeVisible();
  },
);

it("shares an existing card without adding another surface", async () => {
  await render(
    <Card>
      <CardContent>
        <List aria-label="Regional preferences">
          <ListItem>Language</ListItem>
        </List>
      </CardContent>
    </Card>,
  );
  const list = page
    .getByRole("list", { name: "Regional preferences" })
    .element();
  const card = list.closest('[data-slot="card"]')!;
  expect(card).not.toBe(list);
  expect(card.querySelector('[data-slot="card"]')).toBeNull();
  expect(list.getBoundingClientRect().left).toBeGreaterThan(
    card.getBoundingClientRect().left,
  );
});

it("fills a flush card and aligns the divider with the icon and chevron", async () => {
  await render(
    <Card flush className="w-80">
      <List>
        <ListItem
          render={<a href="#members" />}
          icon={<UserRound />}
          actions={<ListItemValue />}
        >
          Members
        </ListItem>
        <ListItem render={<a href="#roles" />}>Roles</ListItem>
      </List>
    </Card>,
  );
  const link = page.getByRole("link", { name: "Members" }).element();
  const card = link.closest('[data-slot="card"]')!.getBoundingClientRect();
  const row = link.getBoundingClientRect();
  const last = page.getByRole("link", { name: "Roles" }).element();
  expect(card.width).toBe(320);
  expect(row.top).toBe(card.top);
  expect(row.bottom).toBe(last.getBoundingClientRect().top);
  expect(row.left).toBe(card.left);
  expect(row.right).toBe(card.right);
  expect(last.getBoundingClientRect().bottom).toBe(card.bottom);

  const divider = getComputedStyle(link.parentElement!, "::after");
  const icon = link
    .querySelector('[data-slot="item-media"]')!
    .getBoundingClientRect();
  const arrow = link
    .querySelector('[data-slot="item-actions"] svg')!
    .getBoundingClientRect();
  expect(divider.borderBottomWidth).toBe("1px");
  expect(parseFloat(divider.left)).toBe(icon.left - row.left);
  expect(parseFloat(divider.right)).toBe(row.right - arrow.right);
  expect(icon.left - row.left).toBeGreaterThan(0);
  expect(
    getComputedStyle(last.parentElement!, "::after").borderBottomWidth,
  ).toBe("0px");
});

it.each(["pointerup", "pointercancel"])(
  "clears the touch highlight on %s",
  async (end) => {
    await render(
      <List>
        <ListItem render={<a href="#settings" />}>Settings</ListItem>
      </List>,
    );
    const link = page.getByRole("link", { name: "Settings" });
    const touch = (type: string) =>
      link.element().dispatchEvent(
        new PointerEvent(type, {
          bubbles: true,
          pointerType: "touch",
          isPrimary: true,
        }),
      );
    touch("pointerdown");
    await expect.element(link).toHaveAttribute("data-touch-pressed");
    touch(end);
    await expect.element(link).not.toHaveAttribute("data-touch-pressed");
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
  // The paragraph clips the full accessible text inside its inline span.
  const description = row.getByRole("paragraph");
  const label = row.getByText("Assignee");
  const value = row.getByText("Suggest only");
  for (const width of [288, 632]) {
    page.getByRole("list").element().style.width = width + "px";
    await expect.element(description).toBeVisible();
    const paragraph = description.element();
    const text = paragraph.getBoundingClientRect();
    expect(paragraph.scrollWidth > paragraph.clientWidth).toBe(width === 288);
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
