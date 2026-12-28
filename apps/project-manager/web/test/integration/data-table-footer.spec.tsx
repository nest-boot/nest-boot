import { expect, it, vi } from "vitest";
import { page } from "vitest/browser";
import { render } from "vitest-browser-react";
import { AppProvider } from "@/components/thread-ui/app-provider/index.js";
import { DataTable } from "@/components/thread-ui/data-table/index.js";
import { ensureTestI18n } from "./test-providers.js";
import type { DataTableProps } from "@/components/thread-ui/data-table/index.js";

async function show(
  props: Pick<
    DataTableProps<{ name: string }>,
    "summary" | "pagination" | "variant"
  >,
) {
  const { container } = await render(
    <AppProvider i18n={await ensureTestI18n()}>
      <DataTable
        columns={[{ id: "name", header: "Name" }]}
        data={[{ name: "Example" }]}
        {...props}
      />
    </AppProvider>,
  );
  return container.querySelector("footer");
}

it("omits the footer when both props are absent", async () => {
  expect(await show({})).toBeNull();
});

it("keeps a zero summary at the start without pagination", async () => {
  const footer = (await show({ summary: 0 }))!;
  expect(footer.textContent).toBe("0");
  expect(footer.querySelector("button")).toBeNull();
  const summary = page.getByText("0").element().getBoundingClientRect();
  expect(summary.right).toBeLessThan(
    footer.getBoundingClientRect().left + footer.clientWidth / 2,
  );
});

it("centers pagination alone and forwards page changes", async () => {
  const onNextPage = vi.fn();
  const footer = (await show({
    pagination: { hasNextPage: true, onNextPage },
  }))!;
  const bounds = footer.getBoundingClientRect();
  const previous = page.getByRole("button", { name: "Previous page" });
  const next = page.getByRole("button", { name: "Next page" });
  await expect.element(previous).toBeDisabled();
  const start = previous.element().getBoundingClientRect().left - bounds.left;
  const end = bounds.right - next.element().getBoundingClientRect().right;
  expect(start).toBeCloseTo(end, 0);
  await next.click();
  expect(onNextPage).toHaveBeenCalledOnce();
});

it.each(["auto", "list"] as const)(
  "places a custom summary before pagination in %s mode",
  async (variant) => {
    const footer = (await show({
      variant,
      summary: <strong>12 results</strong>,
      pagination: { hasPreviousPage: true },
    }))!;
    const summary = page
      .getByText("12 results")
      .element()
      .getBoundingClientRect();
    const next = page.getByRole("button", { name: "Next page" });
    await expect.element(next).toBeDisabled();
    expect(footer.querySelectorAll("button")).toHaveLength(2);
    expect(summary.right).toBeLessThan(
      next.element().getBoundingClientRect().left,
    );
    expect(next.element().getBoundingClientRect().right).toBeGreaterThan(
      footer.getBoundingClientRect().right - 20,
    );
  },
);
