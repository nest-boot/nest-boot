import { useState } from "react";
import { expect, it, vi } from "vitest";
import { page, userEvent } from "vitest/browser";
import { render } from "vitest-browser-react";
import { AppProvider } from "@/components/thread-ui/app-provider/index.js";
import { DataFilter } from "@/components/thread-ui/data-filter/index.js";
import { ensureTestI18n } from "./test-providers.js";

const preset = {
  id: "default",
  name: "预设",
  value: { query: "initial", filter: {} },
};
const saved = {
  id: "team",
  name: "团队",
  readOnly: true,
  shared: true,
  value: { query: "old", filter: {} },
};
const button = (name: string) =>
  page.getByRole("button", { name, exact: true });

it.each([
  { kind: "read-only shared view", source: saved, items: [saved], presets: [] },
  { kind: "preset", source: preset, items: [], presets: [preset] },
])(
  "copies a $kind separately from saving edits, retaining the draft on failure",
  async ({ source, items, presets }) => {
    const onCreate = vi
      .fn()
      .mockRejectedValueOnce(new Error("offline"))
      .mockResolvedValue(undefined);
    const onSelect = vi.fn();
    const onUpdate = vi.fn();
    await render(
      <AppProvider i18n={await ensureTestI18n("zh")}>
        <div className="w-72">
          <DataFilter
            filters={[]}
            value={{ query: "new", filter: {} }}
            views={{
              selectedId: source.id,
              presets,
              items,
              onSelect,
              onCreate,
              onUpdate,
              onDelete: vi.fn(),
              onRename: vi.fn(),
              onShare: vi.fn(),
            }}
          />
        </div>
      </AppProvider>,
    );
    await button("当前视图：" + source.name).click();
    await page
      .getByRole("menuitem", { name: source.name + "的视图操作" })
      .click();
    for (const name of ["重命名视图", "共享视图", "停止共享", "删除视图"]) {
      await expect
        .element(page.getByRole("menuitem", { name }))
        .not.toBeInTheDocument();
    }
    await page.getByRole("menuitem", { name: "复制视图" }).click();
    const field = page.getByRole("textbox", { name: "视图名称" });
    await field.fill("我的副本");
    await userEvent.keyboard("{Enter}");
    await expect
      .element(page.getByRole("alert"))
      .toHaveTextContent("未能保存更改，请重试。");
    await expect.element(field).toHaveValue("我的副本");
    expect(onCreate).toHaveBeenCalledWith("我的副本", source.value);
    await button("取消").click();
    await button("视图操作").click();
    await expect
      .element(page.getByRole("menuitem", { name: "更新视图" }))
      .toHaveAttribute("aria-disabled", "true");
    await page.getByRole("menuitem", { name: "另存为新视图" }).click();
    await field.fill("新的视图");
    await button("保存").click();
    await expect.element(page.getByRole("dialog")).not.toBeInTheDocument();
    expect(onCreate).toHaveBeenLastCalledWith("新的视图", {
      query: "new",
      filter: {},
    });
    expect(onUpdate).not.toHaveBeenCalled();
    await button("视图操作").click();
    await page.getByRole("menuitem", { name: "重置视图" }).click();
    expect(onSelect).toHaveBeenCalledWith({ ...source, readOnly: true });
  },
);

it("applies a selected view and resets uncontrolled edits, preserving keyboard navigation", async () => {
  function Example() {
    const [selectedId, setSelectedId] = useState(preset.id);
    return (
      <DataFilter
        filters={[]}
        views={{
          presets: [preset],
          items: [saved],
          selectedId,
          onSelect: (item) => setSelectedId(item.id),
        }}
      />
    );
  }
  await render(
    <AppProvider i18n={await ensureTestI18n()}>
      <Example />
    </AppProvider>,
  );
  const search = page.getByRole("combobox", { name: "Search" });
  await expect.element(search).toHaveValue("initial");
  await button("View: 预设").click();
  await expect
    .element(page.getByRole("menuitemradio", { name: /团队/ }))
    .toBeVisible();
  await userEvent.keyboard("{ArrowUp}");
  await expect
    .element(page.getByRole("menuitemradio", { name: /团队/ }))
    .toHaveFocus();
  await userEvent.keyboard("{Enter}");
  await expect.element(search).toHaveValue("old");
  await search.fill("temporary");
  await userEvent.keyboard("{Enter}");
  await button("Reset view").click();
  await expect.element(search).toHaveValue("old");
  await expect.element(button("Reset view")).not.toBeInTheDocument();
  await button("View: 团队").click();
  await page.getByRole("menuitemradio", { name: "预设" }).click();
  await expect.element(search).toHaveValue("initial");
});

it("keeps a preset read-only if a saved view reuses its ID", async () => {
  await render(
    <AppProvider i18n={await ensureTestI18n()}>
      <DataFilter
        filters={[]}
        views={{
          selectedId: preset.id,
          presets: [preset],
          items: [{ ...preset, name: "Conflicting view" }],
          onSelect: vi.fn(),
          onDelete: vi.fn(),
        }}
      />
    </AppProvider>,
  );
  await button("View: 预设").click();
  await expect
    .element(page.getByRole("menuitemradio", { name: "预设" }))
    .toBeVisible();
  expect(page.getByRole("menuitemradio").elements()).toHaveLength(1);
  await expect
    .element(page.getByRole("menuitem", { name: /Actions for/ }))
    .not.toBeInTheDocument();
  await userEvent.keyboard("{Escape}");
});

it("returns focus after editing a filter without reopening field suggestions", async () => {
  const active = {
    id: "active",
    name: "Active",
    value: { query: "", filter: {} },
  };
  await render(
    <AppProvider i18n={await ensureTestI18n()}>
      <DataFilter
        filters={[
          {
            type: "select",
            field: "priority",
            label: "Priority",
            operators: ["$in"],
            options: [{ value: "1", label: "High" }],
          },
          { type: "select", field: "status", label: "Status", options: [] },
        ]}
        views={{ selectedId: active.id, items: [active], onSelect: vi.fn() }}
      />
    </AppProvider>,
  );
  const search = page.getByRole("combobox", {
    name: "Search and filter",
    exact: true,
  });
  await search.click();
  await expect
    .element(page.getByRole("option", { name: "Priority" }))
    .toBeVisible();
  await userEvent.keyboard("{ArrowDown}{Enter}");
  await page.getByRole("option", { name: "High" }).click();
  await userEvent.keyboard("{Escape}");
  await expect
    .element(page.getByRole("dialog", { name: "Priority" }))
    .not.toBeInTheDocument();
  await expect.element(search).toHaveAttribute("aria-expanded", "false");
  await expect.element(button("Priority contains High")).toBeVisible();
  await search.click();
  await expect
    .element(page.getByRole("option", { name: "Status" }))
    .toBeVisible();
});

it("limits long view and field menus to a vertically scrollable popup", async () => {
  const items = Array.from({ length: 24 }, (_, index) => ({
    id: String(index),
    name: "List " + index,
    value: { filter: {}, query: "" },
  }));
  await render(
    <AppProvider i18n={await ensureTestI18n()}>
      <div className="w-80">
        <DataFilter
          views={{ items, selectedId: "0", onSelect: vi.fn() }}
          filters={items.map(({ id, name }) => ({
            type: "select",
            label: name,
            field: id,
            options: [],
          }))}
        />
      </div>
    </AppProvider>,
  );
  await button("View: List 0").click();
  const menu = page.getByRole("menu");
  await expect.element(menu).toBeVisible();
  const viewMenu = menu.element();
  expect(viewMenu.scrollHeight).toBeGreaterThan(viewMenu.clientHeight);
  expect(getComputedStyle(viewMenu).overflowY).toBe("auto");
  await userEvent.keyboard("{Escape}");
  await button("Search and filter").click();
  const list = page.getByRole("listbox");
  await expect.element(list).toBeVisible();
  const popup = list.element().parentElement!;
  expect(popup.scrollHeight).toBeGreaterThan(popup.clientHeight);
  expect(getComputedStyle(popup).overflowY).toBe("auto");
  await userEvent.keyboard("{Escape}");
});
