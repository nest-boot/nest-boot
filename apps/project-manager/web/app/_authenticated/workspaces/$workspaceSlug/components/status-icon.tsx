import type { IssueStatusType, ProjectStatusType } from "@/gql/graphql.js";

type Status = { type: IssueStatusType | ProjectStatusType; color: string };

const marks = {
  STARTED: null,
  COMPLETED: <path d="m5.6 10 2.8 2.9 6-6" />,
  CANCELED: <path d="m7 7 6 6m0-6-6 6" />,
  DUPLICATE: <path d="m6 11 5-5m-2 8 5-5" />,
  TRIAGE: <path d="M5 10h10m-7-3-3 3 3 3m4-6 3 3-3 3" />,
  UNSTARTED: null,
  PLANNED: null,
  BACKLOG: null,
};

export function StatusIcon({
  status,
  project = false,
}: {
  status: Status;
  project?: boolean;
}) {
  const { type, color } = status;
  const filled =
    type === "COMPLETED" ||
    type === "CANCELED" ||
    type === "DUPLICATE" ||
    type === "TRIAGE";
  const shape = {
    fill: filled ? color : "none",
    stroke: color,
    strokeWidth: 2,
    strokeDasharray: type === "BACKLOG" ? "2 2" : undefined,
  };
  return (
    <svg
      aria-hidden="true"
      data-status={type}
      className="size-4 shrink-0 self-center"
      viewBox="0 0 20 20"
      strokeLinejoin="round"
    >
      {project ? (
        <path d="M10 1.5 17.5 6v8L10 18.5 2.5 14V6Z" {...shape} />
      ) : (
        <circle cx="10" cy="10" r="8" {...shape} />
      )}
      <g
        stroke={filled ? "var(--primary-foreground)" : "none"}
        strokeWidth="2"
        strokeLinecap="round"
        fill="none"
      >
        {type === "STARTED" ? (
          <path d="M10 5a5 5 0 0 1 0 10Z" fill={color} />
        ) : (
          marks[type]
        )}
      </g>
    </svg>
  );
}

export function issueStatusOption(
  item: Status & { value: string; label: string },
) {
  return {
    value: item.value,
    label: item.label,
    icon: <StatusIcon status={item} />,
  };
}
