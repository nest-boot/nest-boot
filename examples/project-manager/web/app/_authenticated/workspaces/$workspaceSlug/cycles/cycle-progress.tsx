import { useTranslation } from "react-i18next";
import { WorkspaceDate } from "../components/workspace-date";
import type { CycleIssuesQuery } from "@/gql/graphql";

type Period = NonNullable<CycleIssuesQuery["cycle"]>;

export function CycleProgress({ cycle }: { cycle: Period }) {
  const { t } = useTranslation("cycle");
  const title = cycle.closedAt ? t("closed_report") : t("report");
  const series = [
    {
      label: t("scope"),
      value: cycle.scope,
      history: cycle.scopeHistory,
      color: "text-muted-foreground",
    },
    {
      label: t("in_progress"),
      value: cycle.inProgressScope,
      history: cycle.inProgressScopeHistory,
      color: "text-amber-600 dark:text-amber-400",
    },
    {
      label: t("done"),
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
  return (
    <section
      aria-label={title}
      className="space-y-2 rounded-lg border p-4 text-sm"
    >
      <div className="flex justify-between font-medium">
        <span>{title}</span>
        <span>
          {cycle.progress === 1
            ? 100
            : Math.min(99.9, Math.round(cycle.progress * 1000) / 10)}
          %
        </span>
      </div>
      <progress
        className="h-2 w-full"
        aria-label={title}
        max={1}
        value={cycle.progress}
      />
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
            {cycle.defaultIssueEstimate == null
              ? t("capacity_count", { value: Math.round(capacity * 10) / 10 })
              : t("capacity", { value: Math.round(capacity * 10) / 10 })}
            {" · "}
            {cycle.capacityBasedOnMembers
              ? t("member_capacity")
              : t("recent_capacity")}
          </p>
          <meter
            aria-label={t("scope")}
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
                <title>{t("target")}</title>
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
          <p className="text-muted-foreground text-xs">{t("target")}</p>
          <div className="text-muted-foreground flex justify-between text-xs">
            <WorkspaceDate value={cycle.startDate} />
            <WorkspaceDate value={cycle.endDate} />
          </div>
        </>
      )}
      <p className="text-muted-foreground text-xs">
        {cycle.defaultIssueEstimate == null
          ? t("count_weight")
          : t("weight", { value: cycle.defaultIssueEstimate })}
      </p>
    </section>
  );
}
