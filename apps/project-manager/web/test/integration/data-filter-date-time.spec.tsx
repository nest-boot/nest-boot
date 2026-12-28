import { expect, it, vi } from "vitest";
import { page, userEvent } from "vitest/browser";
import { render } from "vitest-browser-react";
import { AppProvider } from "@/components/thread-ui/app-provider/index.js";
import { DataFilter } from "@/components/thread-ui/data-filter/index.js";
import { ensureTestI18n } from "./test-providers.js";

it("edits local clock times for a saved range on mobile and emits UTC instants", async () => {
  await page.viewport(375, 667);
  const onChange = vi.fn();
  const start = new Date(2026, 8, 12, 9, 15);
  const end = new Date(2026, 8, 12, 11, 45);
  try {
    await render(
      <AppProvider i18n={await ensureTestI18n("zh")}>
        <DataFilter
          filters={[
            {
              field: "scheduledAt",
              label: "计划时间",
              type: "datetime-picker",
            },
          ]}
          defaultValue={{
            query: "",
            filter: {
              scheduledAt: {
                $between: [start.toISOString(), end.toISOString()],
              },
            },
          }}
          onChange={onChange}
        />
      </AppProvider>,
    );
    await page.getByRole("button", { name: /计划时间.*09:15:00/ }).click();
    const startButton = page.getByRole("button", { name: "开始时间 09:15:00" });
    const endButton = page.getByRole("button", { name: "结束时间 11:45:00" });
    await expect.element(endButton).toBeVisible();
    expect(
      startButton.element().getBoundingClientRect().left,
    ).toBeGreaterThanOrEqual(0);
    expect(
      endButton.element().getBoundingClientRect().right,
    ).toBeLessThanOrEqual(window.innerWidth);
    await startButton.click();
    const hours = page.getByRole("group", { name: "小时" });
    await expect
      .element(hours.getByRole("button", { name: "12" }))
      .toBeDisabled();
    await hours.getByRole("button", { name: "10" }).click();
    await page
      .getByRole("group", { name: "秒", exact: true })
      .getByRole("button", { name: "25" })
      .click();
    await page.getByRole("button", { name: "确定" }).click();
    await expect
      .element(page.getByRole("button", { name: "开始时间 10:15:25" }))
      .toBeVisible();
    await userEvent.keyboard("{Escape}");
    expect(onChange.mock.lastCall?.[0].filter).toEqual({
      scheduledAt: {
        $between: [
          new Date(2026, 8, 12, 10, 15, 25).toISOString(),
          end.toISOString(),
        ],
      },
    });
  } finally {
    await page.viewport(1280, 800);
  }
});

it("keeps the calendar open while replacing a saved date range", async () => {
  const onChange = vi.fn();
  await render(
    <AppProvider i18n={await ensureTestI18n()}>
      <DataFilter
        filters={[{ field: "due", label: "Due", type: "date-picker" }]}
        defaultValue={{
          query: "",
          filter: { due: { $between: ["2026-09-01", "2026-09-03"] } },
        }}
        onChange={onChange}
      />
    </AppProvider>,
  );
  await page.getByRole("button", { name: /Due between/ }).click();
  await page.getByRole("button", { name: /September 5, 2026/ }).click();
  expect(onChange.mock.lastCall?.[0].filter).toEqual({});
  await expect.element(page.getByRole("dialog", { name: "Due" })).toBeVisible();
  await page.getByRole("button", { name: /September 8, 2026/ }).click();
  expect(onChange.mock.lastCall?.[0].filter.due).toEqual({
    $between: ["2026-09-05", "2026-09-08"],
  });
});
