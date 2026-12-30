import { expect, it } from "vitest";
import { render } from "vitest-browser-react";
import { ProgressRing } from "@/components/thread-ui/progress-ring/index.js";
import { ensureTestI18n } from "./test-providers.js";

it("draws fractional percentages on a 16px ring", async () => {
  await ensureTestI18n("zh");
  const { container } = await render(<ProgressRing value={54.5} />);
  const ring = container.querySelector("svg")!;
  expect(ring.getBoundingClientRect().width).toBe(16);
  expect(ring.getAttribute("aria-label")).toBe("进度");
  expect(ring.getAttribute("aria-valuenow")).toBe("54.5");
  const arc = ring.querySelector("circle:last-child") as SVGCircleElement;
  expect(arc.pathLength.baseVal).toBe(100);
  expect(arc.getAttribute("stroke-dasharray")).toBe("54.5 100");
  // Sample away from the edge to allow for browser path approximation.
  const point = (fraction: number) =>
    arc.getPointAtLength(arc.getTotalLength() * fraction);
  expect(arc.isPointInStroke(point(0.52))).toBe(true);
  expect(arc.isPointInStroke(point(0.57))).toBe(false);
});

it("distinguishes zero, indeterminate and complete progress", async () => {
  await ensureTestI18n();
  const { container, rerender } = await render(<ProgressRing value={null} />);
  const ring = container.querySelector("svg")!;
  expect(ring.hasAttribute("aria-valuenow")).toBe(false);
  await rerender(<ProgressRing value={0} />);
  expect(ring.getAttribute("aria-valuenow")).toBe("0");
  await rerender(<ProgressRing value={100} color="green" />);
  expect(ring.getAttribute("aria-valuenow")).toBe("100");
});
