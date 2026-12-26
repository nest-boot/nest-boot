import { useQuery } from "@apollo/client/react";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { Button } from "@/components/thread-ui/button/index.js";
import {
  DataTable,
  createDataTableColumnHelper,
} from "@/components/thread-ui/data-table/index.js";
import { useAbility } from "@/contexts/ability-context.js";
import { graphql } from "@/gql/index.js";
import { connectionPagination } from "../components/connection-navigation.js";
import { workspaceRequest } from "../components/workspace-form.js";
import { useSelectedWorkspaceContext } from "../contexts/selected-workspace-context.js";
import { IssueTitle } from "../issues/components/issue-title.js";
import { useEstimation } from "../issues/components/use-estimation.js";
import { useIssueStatusName } from "../issues/components/use-issue-status-name.js";
import { CycleProgress } from "./cycle-progress.js";

const cycleIssues = graphql(`
  query CycleIssues(
    $id: ID!
    $history: Boolean!
    $unfinished: Boolean!
    $filter: IssueFilter!
    $completed: IssueFilter!
    $after: String
  ) {
    cycle(id: $id) {
      id
      startDate
      endDate
      closedAt
      progress
      defaultIssueEstimate
      scope
      completedScope
      inProgressScope
      isActive
      isFuture
      capacityBasedOnMembers @include(if: $history)
      capacity @include(if: $history)
      scopeHistory @include(if: $history)
      completedScopeHistory @include(if: $history)
      inProgressScopeHistory @include(if: $history)
      uncompletedIssuesUponClose(first: 30, after: $after)
        @include(if: $unfinished) {
        edges {
          node {
            id
            number
            title
            estimate
            status {
              id
              name
              type
            }
          }
        }
        pageInfo {
          hasNextPage
          endCursor
        }
      }
    }
    issues(first: 30, filter: $filter, after: $after) @skip(if: $unfinished) {
      edges {
        node {
          id
          number
          title
          estimate
          status {
            id
            name
            type
          }
        }
      }
      pageInfo {
        hasNextPage
        endCursor
      }
    }
    total: issuesCount(filter: $filter) {
      count
      precision
    }
    completed: issuesCount(filter: $completed) {
      count
      precision
    }
  }
`);

export function CycleWork({ id }: { id: string }) {
  const { t } = useTranslation("cycle");
  const workspace = useSelectedWorkspaceContext();
  const statusName = useIssueStatusName();
  const estimation = useEstimation();
  const [cursors, setCursors] = useState<Array<string | null>>([null]);
  const history = useAbility().can("read", "IssueHistory");
  const [unfinished, setUnfinished] = useState(false);
  const filter = { cycle_id: { $eq: id } };
  const { data, error, loading } = useQuery(cycleIssues, {
    context: workspaceRequest(workspace.slug),
    variables: {
      id,
      history,
      unfinished,
      filter,
      completed: { ...filter, completed_at: { $ne: null } },
      after: cursors.at(-1),
    },
    fetchPolicy: "no-cache",
  });
  if (error) return <p role="alert">{t("load_failed")}</p>;
  if (loading || !data) return <p role="status">{t("loading")}</p>;
  const { completed, total, cycle } = data;
  const issues = unfinished ? cycle?.uncompletedIssuesUponClose : data.issues;
  if (!cycle || !issues) return <p role="alert">{t("load_failed")}</p>;
  const rows = issues.edges.map(({ node }) => node);
  const helper = createDataTableColumnHelper<(typeof rows)[number]>();
  const progress = t("progress", {
    done:
      completed.precision === "AT_LEAST"
        ? `${completed.count}+`
        : completed.count,
    total: total.precision === "AT_LEAST" ? `${total.count}+` : total.count,
  });
  return (
    <>
      <CycleProgress cycle={cycle} />
      {history && cycle.closedAt && (
        <div className="flex flex-wrap gap-2">
          {[false, true].map((value) => (
            <Button
              key={String(value)}
              size="sm"
              variant={unfinished === value ? "secondary" : "outline"}
              aria-pressed={unfinished === value}
              onClick={() => {
                setUnfinished(value);
                setCursors([null]);
              }}
            >
              {value ? t("report.unfinished") : t("report.assigned")}
            </Button>
          ))}
        </div>
      )}
      {!rows.length ? (
        <p className="text-muted-foreground text-sm">
          {unfinished ? t("report.none_unfinished") : t("empty")}
        </p>
      ) : (
        <>
          {!unfinished && (
            <p className="text-muted-foreground text-sm">{progress}</p>
          )}
          <DataTable
            data={rows}
            columns={helper.columns([
              helper.column("title", {
                listSlot: "primary",
                header: t("issue:field.title"),
                size: 320,
                render: (props, { row }) => (
                  <div {...props}>
                    <IssueTitle issue={row.original} />
                  </div>
                ),
              }),
              helper.column("status", {
                listSlot: "inline",
                header: t("common:field.status"),
                size: 110,
                getValue: (issue) => statusName(issue.status),
              }),
              helper.column("estimate", {
                header: t("common:field.estimate"),
                size: 100,
                hidden: !estimation.enabled,
                getValue: (issue) => estimation.label(issue.estimate),
              }),
            ])}
            pagination={connectionPagination({
              cursors,
              setCursors,
              pageInfo: issues.pageInfo,
            })}
          />
        </>
      )}
    </>
  );
}
