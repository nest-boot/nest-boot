import { expect, it } from "vitest";
import { render } from "vitest-browser-react";
import { StatusBadge } from "@/components/thread-ui/status-badge/index.js";
import { ensureTestI18n } from "./test-providers.js";

it("keeps a plain status without progress and distinguishes zero from missing progress", async () => {
  await ensureTestI18n("zh");
  const { container, rerender } = await render(
    <StatusBadge color="gray">等待中</StatusBadge>,
  );
  expect(container.textContent).toBe("等待中");
  expect(container.querySelector('[role="progressbar"]')).toBeNull();
  expect(container.querySelector('[tabindex="0"]')).toBeNull();

  await rerender(
    <StatusBadge color="gray" progress={0}>
      等待中
    </StatusBadge>,
  );
  const ring = container.querySelector('[role="progressbar"]')!;
  expect(ring.getAttribute("aria-valuenow")).toBe("0");
  expect(ring.getBoundingClientRect().width).toBe(12);
  expect(ring.nextSibling?.textContent).toBe("等待中");
  expect(container.textContent).toBe("等待中");

  await rerender(
    <StatusBadge color="blue" progress={null}>
      处理中
    </StatusBadge>,
  );
  expect(container.textContent).toBe("处理中");
  expect(container.querySelector('[role="progressbar"]')).toBeNull();
});
