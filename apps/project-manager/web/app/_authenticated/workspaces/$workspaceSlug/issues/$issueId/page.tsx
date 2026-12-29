import { useState } from "react";
import { useApolloClient, useQuery } from "@apollo/client/react";
import { createFileRoute } from "@tanstack/react-router";
import { useTranslation } from "react-i18next";
import { Card, CardContent } from "@/components/thread-ui/card/index.js";
import { refreshAfterMutation } from "@/lib/refresh-after-mutation.js";
import { QueryReadError } from "@/components/query-feedback.js";
import { issueSearchSchema } from "@/schemas/issue-search-schema.js";
import { useAuthUserContext } from "@/app/_authenticated/contexts/auth-user-context.js";
import { useStoredResourceSearch } from "@/hooks/use-resource-navigation.js";

import { Link } from "@/components/link";
import { Page } from "@/components/thread-ui/page";
import { useAbility } from "@/contexts/ability-context";
import { graphql } from "@/gql";
import { useIssueStatusOptions } from "../components/use-issue-status-options.js";
import { IssueEditor } from "../components/issue-editor.js";
import { DetailLayout } from "../../components/detail-layout.js";
import {
  DetailProperties,
  PriorityProperty,
} from "../../components/detail-properties.js";
import { Markdown } from "../../components/markdown";
import { WorkspaceDate } from "../../components/workspace-date";
import { workspaceRequest } from "../../components/workspace-form";
import { useEstimation } from "../components/use-estimation";
import { useSelectedWorkspaceContext } from "../../contexts/selected-workspace-context";
import { useWorkspaceToday } from "../../hooks/use-workspace-today";
import { TriageActions } from "../../triage/triage-actions";
import { useIssueStatusName } from "../components/use-issue-status-name";
import { Comments } from "../../components/comments";

import { IssueDescriptionFiles } from "./components/issue-description-files";
import { IssueLabels } from "./components/issue-labels";
import { IssueRelations } from "./components/issue-relations";
import {
  IssueSuggestions,
  issueSuggestionsQuery,
} from "./components/issue-suggestions";
import { IssueSubIssues } from "./components/issue-sub-issues";

const duplicateRelationFilter = { type: { $eq: "DUPLICATE" } };

const issueQuery = graphql(`
  query IssueDetails(
    $id: ID!
    $withCycles: Boolean!
    $duplicateFilter: IssueRelationFilter
  ) {
    issue(id: $id) {
      id
      title
      number
      description
      archivedAt
      trashedAt
      dueDate
      estimate
      priority
      project {
        id
        name
      }
      startedAt
      completedAt
      canceledAt
      cycle @include(if: $withCycles) {
        id
        number
      }
      triageSnoozedUntil
      parent {
        id
        number
        title
      }
      duplicateRelations: relations(first: 1, filter: $duplicateFilter) {
        edges {
          node {
            id
            relatedIssue {
              id
              number
              title
            }
          }
        }
      }
      assignee {
        id
        name
      }
      status {
        id
        name
        type
      }
    }
  }
`);

export const Route = createFileRoute(
  "/_authenticated/workspaces/$workspaceSlug/issues/$issueId/",
)({
  component: IssuePage,
});

function IssuePage() {
  const { issueId } = Route.useParams();
  const workspace = useSelectedWorkspaceContext();
  return <IssueDetails key={`${workspace.id}:${issueId}`} issueId={issueId} />;
}

function IssueDetails({ issueId }: { issueId: string }) {
  const { t, i18n } = useTranslation("issue");
  const estimation = useEstimation();
  const today = useWorkspaceToday();
  const statusName = useIssueStatusName();
  const workspace = useSelectedWorkspaceContext();
  const { search: backSearch } = useStoredResourceSearch({
    key: [useAuthUserContext().id, workspace.id, "issues"],
    searchSchema: issueSearchSchema,
  });
  const client = useApolloClient();
  const ability = useAbility();
  const canRead = ability.can("read", "Issue");
  const { data, loading, error, refetch } = useQuery(issueQuery, {
    variables: {
      id: issueId,
      withCycles: ability.can("read", "Cycle"),
      duplicateFilter: duplicateRelationFilter,
    },
    context: workspaceRequest(workspace.slug),
    fetchPolicy: "no-cache",
    skip: !canRead,
  });
  const issue = data?.issue;
  const duplicateOf = issue?.duplicateRelations.edges[0]?.node.relatedIssue;
  const writable = !!issue && !issue.archivedAt && !issue.trashedAt;
  const [editing, setEditing] = useState(false);
  const canEdit = writable && ability.can("update", "Issue");
  const { workspaceIssueStatuses, statusOptions, defaultStatusId } =
    useIssueStatusOptions(workspace.slug, !editing || !canEdit);
  const snoozed =
    !!issue?.triageSnoozedUntil &&
    Date.parse(issue.triageSnoozedUntil) > Date.now();
  async function refreshReview() {
    await Promise.all([
      refreshIssue(),
      client.refetchQueries({ include: [issueSuggestionsQuery] }),
    ]);
  }
  async function refreshIssue() {
    await refetch();
  }
  const dateTimeFormat = new Intl.DateTimeFormat(i18n.resolvedLanguage, {
    dateStyle: "medium",
    timeStyle: "short",
  });
  return (
    <Page
      breadcrumbActions={[
        {
          label: t("title"),
          render: (
            <Link
              to="/workspaces/$workspaceSlug/issues"
              params={{ workspaceSlug: workspace.slug }}
              search={backSearch}
            />
          ),
        },
      ]}
      primaryAction={
        canEdit && !editing
          ? {
              label: t("common:action.edit"),
              "aria-label": t("edit"),
              onAction: () => setEditing(true),
            }
          : undefined
      }
      title={issue ? `#${issue.number} · ${issue.title}` : t("details")}
    >
      <DetailLayout
        editor={
          editing &&
          canEdit &&
          issue &&
          (workspaceIssueStatuses.error ? (
            <QueryReadError retry={workspaceIssueStatuses.refetch} />
          ) : workspaceIssueStatuses.loading ? (
            <p role="status">{t("common:query.loading")}</p>
          ) : (
            <IssueEditor
              issue={issue}
              estimation={estimation}
              workspaceSelector={workspace.slug}
              statusOptions={statusOptions}
              defaultStatusId={defaultStatusId}
              onClose={() => setEditing(false)}
              onSaved={async () => {
                setEditing(false);
                await refreshAfterMutation(refreshIssue, { retryInPage: true });
              }}
            />
          ))
        }
        properties={
          issue && (
            <DetailProperties>
              <div>
                <dt>{t("common:field.status")}</dt>
                <dd>{statusName(issue.status)}</dd>
              </div>
              <div>
                <dt>{t("assignee")}</dt>
                <dd>{issue.assignee?.name ?? t("unassigned")}</dd>
              </div>
              <PriorityProperty value={issue.priority} />
              {issue.project && ability.can("read", "Project") && (
                <div>
                  <dt>{t("project:field")}</dt>
                  <dd>
                    <Link
                      className="underline"
                      to="/workspaces/$workspaceSlug/projects/$projectId"
                      params={{
                        workspaceSlug: workspace.slug,
                        projectId: issue.project.id,
                      }}
                    >
                      {issue.project.name}
                    </Link>
                  </dd>
                </div>
              )}
              {issue.cycle && (
                <div>
                  <dt>{t("cycle:field")}</dt>
                  <dd>{t("cycle:number", { number: issue.cycle.number })}</dd>
                </div>
              )}
              {issue.parent && (
                <div>
                  <dt>{t("parent.label")}</dt>
                  <dd>
                    <Link
                      className="underline"
                      to="/workspaces/$workspaceSlug/issues/$issueId"
                      params={{
                        workspaceSlug: workspace.slug,
                        issueId: issue.parent.id,
                      }}
                    >
                      #{issue.parent.number} · {issue.parent.title}
                    </Link>
                  </dd>
                </div>
              )}
              {duplicateOf && (
                <div>
                  <dt>{t("relation.duplicate_of")}</dt>
                  <dd>
                    <Link
                      className="underline"
                      to="/workspaces/$workspaceSlug/issues/$issueId"
                      params={{
                        workspaceSlug: workspace.slug,
                        issueId: duplicateOf.id,
                      }}
                    >
                      #{duplicateOf.number} · {duplicateOf.title}
                    </Link>
                  </dd>
                </div>
              )}
              {estimation.enabled && (
                <div>
                  <dt>{t("common:field.estimate")}</dt>
                  <dd>{estimation.label(issue.estimate)}</dd>
                </div>
              )}
              {issue.dueDate && (
                <div>
                  <dt>{t("common:field.due_date")}</dt>
                  <dd>
                    <WorkspaceDate
                      value={issue.dueDate}
                      overdue={
                        writable &&
                        issue.dueDate < today &&
                        !["CANCELED", "COMPLETED", "DUPLICATE"].includes(
                          issue.status.type,
                        )
                      }
                    />
                  </dd>
                </div>
              )}
              {issue.startedAt && (
                <div>
                  <dt>{t("started_at")}</dt>
                  <dd>
                    <time dateTime={issue.startedAt}>
                      {dateTimeFormat.format(new Date(issue.startedAt))}
                    </time>
                  </dd>
                </div>
              )}
              {issue.completedAt && (
                <div>
                  <dt>{t("completed_at")}</dt>
                  <dd>
                    <time dateTime={issue.completedAt}>
                      {dateTimeFormat.format(new Date(issue.completedAt))}
                    </time>
                  </dd>
                </div>
              )}
              {issue.canceledAt && (
                <div>
                  <dt>{t("canceled_at")}</dt>
                  <dd>
                    <time dateTime={issue.canceledAt}>
                      {dateTimeFormat.format(new Date(issue.canceledAt))}
                    </time>
                  </dd>
                </div>
              )}
            </DetailProperties>
          )
        }
        related={
          issue && (
            <>
              <IssueRelations
                issueId={issueId}
                editable={writable && ability.can("update", "Issue")}
                onChanged={refreshReview}
              />
              {ability.can("read", "IssueLabel") && (
                <IssueLabels
                  onChanged={refreshReview}
                  issueId={issueId}
                  editable={writable && ability.can("update", "Issue")}
                />
              )}
              {ability.can("read", "WorkspaceFile") && (
                <IssueDescriptionFiles
                  key={issue.description}
                  issueId={issueId}
                />
              )}
            </>
          )
        }
        discussion={
          issue &&
          (ability.can("read", "IssueComment") ||
            (writable && ability.can("create", "IssueComment"))) && (
            <Comments
              subject="IssueComment"
              ownerId={issueId}
              key={issueId}
              writable={writable}
              onCreated={snoozed ? refreshIssue : undefined}
            />
          )
        }
      >
        {!canRead && <p>{t("read_denied")}</p>}
        {loading && <p role="status">{t("common:query.loading")}</p>}
        {error && (
          <QueryReadError title={t("detail_load_failed")} retry={refetch} />
        )}
        {issue?.description && (
          <Card>
            <CardContent>
              <Markdown>{issue.description}</Markdown>
            </CardContent>
          </Card>
        )}
        {writable && !editing && issue.status.type !== "DUPLICATE" && (
          <IssueSuggestions
            key={issueId}
            issueId={issueId}
            number={issue.number}
            editable={canEdit}
            onApplied={refreshIssue}
          />
        )}
        {writable && issue.status.type === "TRIAGE" && (
          <Card>
            <CardContent>
              <section aria-label={t("status.triage")} className="space-y-2">
                <Link
                  className="text-sm underline"
                  to="/workspaces/$workspaceSlug/triage"
                  params={{ workspaceSlug: workspace.slug }}
                >
                  {t("status.triage")}
                </Link>
                {snoozed && issue.triageSnoozedUntil && (
                  <div className="text-muted-foreground text-sm">
                    {t("triage.snoozed")} ·{" "}
                    <time dateTime={issue.triageSnoozedUntil}>
                      {dateTimeFormat.format(
                        new Date(issue.triageSnoozedUntil),
                      )}
                    </time>
                  </div>
                )}
                {ability.can("update", "Issue") && (
                  <TriageActions
                    needsPriority={
                      workspace.workflowSettings?.triageRequirePriority === true &&
                      issue.priority == null
                    }
                    issueId={issueId}
                    snoozed={snoozed}
                    refresh={refreshIssue}
                  />
                )}
              </section>
            </CardContent>
          </Card>
        )}
        {issue && (
          <IssueSubIssues
            issueId={issueId}
            editable={writable && ability.can("update", "Issue")}
            canCreate={writable && ability.can("create", "Issue")}
            onChanged={refreshIssue}
          />
        )}
      </DetailLayout>
    </Page>
  );
}
