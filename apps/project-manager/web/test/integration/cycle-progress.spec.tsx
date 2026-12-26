import { expect, it } from "vitest";
import { render } from "vitest-browser-react";
import { CycleProgress } from "@/app/_authenticated/workspaces/$workspaceSlug/cycles/cycle-progress";
import { ensureTestI18n } from "./test-providers";

it.each([true, false])(
  "only adds a live day for an active cycle (active=%s)",
  async (isActive) => {
    const i18n = await ensureTestI18n();
    await i18n.loadNamespaces(["cycle", "common"]);
    const history = Array<number>(isActive ? 6 : 7).fill(1);
    const cycle = {
      id: "period",
      startDate: "2026-12-14",
      endDate: "2026-12-20",
      closedAt: null,
      isActive,
      isFuture: false,
      progress: 1,
      defaultIssueEstimate: null,
      scope: 1,
      completedScope: 1,
      inProgressScope: 0,
      scopeHistory: history,
      completedScopeHistory: history,
      inProgressScopeHistory: history.map(() => 0),
    };
    const { container } = await render(<CycleProgress cycle={cycle} />);
    expect(container.querySelectorAll("svg rect")).toHaveLength(7);
    for (const line of container.querySelectorAll("polyline")) {
      expect(line.points.getItem(line.points.numberOfItems - 1).x).toBe(396);
    }
  },
);

it.each([
  ["en", null, 1, "1 issue"],
  ["en", null, 2, "2 issues"],
  ["en", 0, 1.01, "1 point"],
  ["en", 1, 1.5, "1.5 points"],
  ["zh", null, 1, "1 个任务"],
  ["zh", 0, 0, "0 点"],
] as const)(
  "reports %s capacity for default weight %s and capacity %s",
  async (language, defaultIssueEstimate, capacity, expected) => {
    const i18n = await ensureTestI18n(language);
    await i18n.loadNamespaces("cycle");
    const { container } = await render(
      <CycleProgress
        cycle={{
          id: "future",
          startDate: "2027-01-04",
          endDate: "2027-01-10",
          closedAt: null,
          isActive: false,
          isFuture: true,
          progress: 0,
          defaultIssueEstimate,
          capacity,
          capacityBasedOnMembers: false,
          scope: 0,
          completedScope: 0,
          inProgressScope: 0,
        }}
      />,
    );
    expect(container.textContent).toContain("· " + expected + " ·");
  },
);
