import { useTranslation } from "react-i18next";
import { z } from "zod";
import { createDataTableColumnHelper } from "@/components/thread-ui/data-table/index.js";
import { useAbility } from "@/contexts/ability-context.js";
import { IssueOrderField } from "@/gql/graphql.js";
import { useListSort } from "@/hooks/use-list-sort.js";
import { useWorkspaceConnection } from "../../hooks/use-workspace-connection.js";
import { issueFilter } from "../../components/saved-view-value.js";
import { renderIssueStatus } from "./issue-status-label.js";
import {
  pickerIssuesQuery,
  projectIssuesQuery,
  subIssuesQuery,
} from "./embedded-issue-queries.js";
import type { EmbeddedIssue } from "./embedded-issue-queries.js";
import type { IssueOrder } from "@/gql/graphql.js";

type Scope =
  | { kind: "children" | "project"; id: string }
  | { kind: "picker"; excludeNumber: number; unparented: boolean };

const orderField = z.enum(IssueOrderField);

const columns = createDataTableColumnHelper<EmbeddedIssue>();

export function useEmbeddedIssueSource(scope: Scope) {
  const { t } = useTranslation("issue");
  const withMembers = useAbility().can("read", "WorkspaceMember");
  const sub = scope.kind === "children";
  const sort = useListSort([
    ...(sub ? ["SUB_ISSUE_POSITION" as const] : []),
    "NUMBER",
    "TITLE",
    "PRIORITY",
    "DUE_DATE",
    "CREATED_AT",
    "UPDATED_AT",
  ]);
  const defaultOrder: IssueOrder = sub
    ? { field: "SUB_ISSUE_POSITION", direction: "ASC" }
    : { field: "NUMBER", direction: "DESC" };
  const source = useWorkspaceConnection<EmbeddedIssue>({
    scopeKey: scope,
    requestKey: withMembers,
    pageSize: scope.kind === "picker" ? 10 : sub ? 20 : 30,
    defaultValue: {
      filter: {},
      query: "",
      orderBy: defaultOrder,
    },
    sort,
    async request(client, { variables: params, ...options }) {
      const orderBy = params.orderBy ?? defaultOrder;
      const variables = {
        ...params,
        withMembers,
        orderBy: {
          field: orderField.parse(orderBy.field),
          direction: orderBy.direction,
        },
        filter: issueFilter(params.filter),
      };
      if (scope.kind === "picker") {
        const { data } = await client.query({
          ...options,
          query: pickerIssuesQuery,
          variables: {
            ...variables,
            filter: {
              ...variables.filter,
              number: { $ne: scope.excludeNumber },
              ...(scope.unparented ? { parent_id: { $eq: null } } : {}),
            },
          },
        });
        return data?.issues;
      }
      const scoped = { ...options, variables: { ...variables, id: scope.id } };
      if (scope.kind === "children") {
        const { data } = await client.query({
          ...scoped,
          query: subIssuesQuery,
        });
        return data?.issue.children;
      }
      const { data } = await client.query({
        ...scoped,
        query: projectIssuesQuery,
      });
      return data?.project?.issues;
    },
  });
  const fields = columns.columns([
    columns.column("status", {
      header: t("common:field.status"),
      size: 108,
      render: renderIssueStatus,
    }),
    columns.column("assignee", {
      header: t("assignee"),
      size: 92,
      hidden: !withMembers,
      field: "assignee.name",
    }),
  ]);
  return { source, fields };
}
