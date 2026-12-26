import { useTranslation } from "react-i18next";
import { WorkspaceDate } from "../components/workspace-date";
import { ProgressBar } from "./progress-bar.js";
import type { CycleIssuesQuery } from "@/gql/graphql";

type Period = NonNullable<CycleIssuesQuery["cycle"]>;

export function CycleProgress({ cycle }: { cycle: Period }) {
  const { t } = useTranslation("cycle");
  const title = cycle.closedAt ? t("report.closed") : t("report.title");
  const series = [
    {
      label: t("report.scope"),
      value: cycle.scope,
      history: cycle.scopeHistory,
      color: "text-muted-foreground",
    },
    {
      label: t("report.in_progress"),
      value: cycle.inProgressScope,
      history: cycle.inProgressScopeHistory,
      color: "text-amber-600 dark:text-amber-400",
    },
    {
      label: t("report.done"),
      value: cycle.completedScope,
      history: cycle.completedScopeHistory,
      color: "text-blue-600 dark:text-blue-400",
    },
  ].map((line) => ({
    ...line,
    points: cycle.isActive
      ? [...(line.history ?? []), line.value]
      : (line.history ?? []),
  }));
  const [scope, started, done] = series;
  const max = Math.max(1, ...scope.points);
  const days =
    1 + (Date.parse(cycle.endDate) - Date.parse(cycle.startDate)) / 86400000;
  const x = (i: number) => 4 + (392 * i) / days;
  const y = (v: number) => 86 - (80 * v) / max;
  const target = [0];
  const first = new Date(cycle.startDate).getUTCDay();
  for (let day = 0; day < days; day++) {
    const weekday = (first + day) % 7;
    target.push(target[day] + (weekday === 0 || weekday === 6 ? 0 : 1));
  }
  const capacity = cycle.capacity;
  const byCount = cycle.defaultIssueEstimate == null;
  const capacityLabel = (value: number) => {
    const count = Math.round(value * 10) / 10;
    return byCount
      ? t("report.capacity_issues", { count })
      : t("report.capacity_points", { count });
  };
  return (
    <section aria-label={title} className="space-y-2 border-b pb-4">
      <ProgressBar title={title} value={cycle.progress} />
      <div className="flex flex-wrap gap-x-5 gap-y-1">
        {series.map((line) => (
          <span key={line.label} className="flex items-center gap-1.5">
            <span
              aria-hidden
              className={`size-2 rounded-full bg-current ${line.color}`}
            />
            {line.label} <b>{line.value}</b>
          </span>
        ))}
      </div>
      {capacity != null && (
        <div className="space-y-1">
          <p>
            {capacityLabel(capacity)}
            {" · "}
            {cycle.capacityBasedOnMembers
              ? byCount
                ? t("report.member_capacity_count")
                : t("report.member_capacity")
              : t("report.recent_capacity")}
          </p>
          <meter
            aria-label={t("report.scope")}
            className="w-full"
            min={0}
            max={Math.max(1, capacity, cycle.scope)}
            high={capacity}
            optimum={0}
            value={cycle.scope}
          />
        </div>
      )}
      {!cycle.isFuture && cycle.scopeHistory && scope.points.length > 0 && (
        <>
          <svg
            role="img"
            aria-label={title}
            className="w-full"
            viewBox="0 0 400 92"
          >
            {[6, 46, 86].map((y) => (
              <path
                key={y}
                d={`M4 ${y}H396`}
                stroke="currentColor"
                opacity=".12"
              />
            ))}
            {done.points.map((v, i) => (
              <rect
                key={i}
                x={x(i) + (0.1 * 392) / days}
                width={(0.8 * 392) / days}
                y={y(v)}
                height={86 - y(v)}
                fill="currentColor"
                className={done.color}
                opacity=".15"
              />
            ))}
            {target[days] > 0 && (
              <polyline
                className={done.color}
                stroke="currentColor"
                strokeDasharray="3 3"
                fill="none"
                points={target
                  .map(
                    (n, i) => `${x(i)},${y((cycle.scope * n) / target[days])}`,
                  )
                  .join(" ")}
              >
                <title>{t("report.target")}</title>
              </polyline>
            )}
            {series.map((line) => (
              <polyline
                key={line.label}
                className={line.color}
                fill="none"
                stroke="currentColor"
                strokeWidth={2}
                strokeLinejoin="round"
                points={[
                  line === scope ? line.points[0] : 0,
                  ...line.points.map((v, i) =>
                    line === started ? v + done.points[i] : v,
                  ),
                ]
                  .map((v, i) => `${x(i)},${y(v)}`)
                  .join(" ")}
              >
                <title>
                  {line.label} · {line.points.join(", ")}
                </title>
              </polyline>
            ))}
          </svg>
          <p className="text-muted-foreground text-xs">{t("report.target")}</p>
          <div className="text-muted-foreground flex justify-between text-xs">
            <WorkspaceDate value={cycle.startDate} />
            <WorkspaceDate value={cycle.endDate} />
          </div>
        </>
      )}
      <p className="text-muted-foreground text-xs">
        {byCount
          ? t("report.count_weight")
          : t("report.weight", { value: cycle.defaultIssueEstimate })}
      </p>
    </section>
  );
}
