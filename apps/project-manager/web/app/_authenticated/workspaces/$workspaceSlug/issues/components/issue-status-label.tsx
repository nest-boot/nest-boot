import { StatusIcon } from "../../components/status-icon.js";
import {
  issueStatusColor,
  useIssueStatusName,
} from "./use-issue-status-name.js";
import type { DataTableRenderProps } from "@/components/thread-ui/data-table/index.js";
import type { IssueStatusType } from "@/gql/graphql.js";

type Status = { type: IssueStatusType; color: string; name: string };

export function IssueStatusLabel({ status }: { status: Status }) {
  const statusName = useIssueStatusName();
  return (
    <span className="inline-flex items-center gap-2 wrap-anywhere">
      <StatusIcon
        status={{ type: status.type, color: issueStatusColor(status) }}
      />
      {statusName(status)}
    </span>
  );
}

export function renderIssueStatus(
  props: DataTableRenderProps,
  { row }: { row: { original: { status: Status } } },
) {
  return (
    <span {...props}>
      <IssueStatusLabel status={row.original.status} />
    </span>
  );
}
