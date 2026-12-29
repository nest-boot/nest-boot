import { useApolloClient, useQuery } from "@apollo/client/react";
import { useRef, useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { useTranslation } from "react-i18next";
import {
  PropertyBar,
  PropertyList,
} from "@/components/thread-ui/property-list/index.js";
import { Card, CardContent } from "@/components/thread-ui/card/index.js";
import { QueryReadError } from "@/components/query-feedback.js";
import { issueSearchSchema } from "@/schemas/issue-search-schema.js";
import { useAuthUserContext } from "@/app/_authenticated/contexts/auth-user-context.js";
import { useStoredResourceSearch } from "@/hooks/use-resource-navigation.js";

import { Link } from "@/components/link";
import { Page } from "@/components/thread-ui/page";
import { useAbility } from "@/contexts/ability-context";
import { graphql } from "@/gql";
import { isAccessDenied } from "@/lib/auth-errors.js";
import { FieldSet } from "@/components/thread-ui/field/index.js";
import { SaveBar } from "@/components/form/save-bar.js";
import { AttachmentList } from "../../components/attachment-list.js";
import { DescriptionFields } from "../../components/description-fields.js";
import { DetailLayout } from "../../components/detail-layout.js";
import { Markdown } from "../../components/markdown";
import { workspaceRequest } from "../../components/workspace-form";
import { useEstimation } from "../components/use-estimation";
import { useSelectedWorkspaceContext } from "../../contexts/selected-workspace-context";
import { TriageActions } from "../../triage/triage-actions";
import { Comments } from "../../components/comments";
import { EmbeddedIssueList } from "../components/embedded-issue-list.js";
import { useIssueStatusOptions } from "../components/use-issue-status-options.js";
import { useIssueForm } from "./components/use-issue-form.js";
import { IssueProperties } from "./components/issue-properties.js";

import { IssueLabels } from "./components/issue-labels";
import { IssueRelations } from "./components/issue-relations";
import {
  IssueSuggestions,
  issueSuggestionsQuery,
} from "./components/issue-suggestions";

const duplicateRelationFilter = { type: { $eq: "DUPLICATE" } };

const issueQuery = graphql(`
  query IssueDetails(
    $id: ID!
    $withCycles: Boolean!
    $withLabels: Boolean!
    $withFiles: Boolean!
    $withImages: Boolean!
    $duplicateFilter: IssueRelationFilter
  ) {
    issue(id: $id) {
      id
      title
      number
      description
      attachments(first: 100) @include(if: $withFiles) {
        edges {
          node {
            id
            file {
              id
              filename
              url
            }
          }
        }
      }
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
      labels(first: 100) @include(if: $withLabels) {
        edges {
          node {
            id
            name
            color
            isGroup
            retiredAt
            groupType
            parent {
              id
              name
              groupType
            }
          }
        }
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
        user @include(if: $withImages) {
          id
          image
        }
      }
      status {
        color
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
  const workspace = useSelectedWorkspaceContext();
  const { search: backSearch } = useStoredResourceSearch({
    key: [useAuthUserContext().id, workspace.id, "issues"],
    searchSchema: issueSearchSchema,
  });
  const client = useApolloClient();
  const ability = useAbility();
  const canRead = ability.can("read", "Issue");
  const { data, previousData, loading, error, refetch } = useQuery(issueQuery, {
    variables: {
      id: issueId,
      withCycles: ability.can("read", "Cycle"),
      withFiles: ability.can("read", "WorkspaceFile"),
      withImages:
        ability.can("read", "User") && ability.can("read", "WorkspaceMember"),
      withLabels: ability.can("read", "IssueLabel"),
      duplicateFilter: duplicateRelationFilter,
    },
    context: workspaceRequest(workspace.slug),
    fetchPolicy: "no-cache",
    skip: !canRead,
  });
  const issue = canRead
    ? (data ?? (error && !isAccessDenied(error) ? previousData : undefined))
        ?.issue
    : undefined;
  const writable = !!issue && !issue.archivedAt && !issue.trashedAt;
  const canEdit = writable && ability.can("update", "Issue");
  const dropZone = useRef<HTMLFormElement>(null);
  const [linking, setLinking] = useState(false);
  const canCreate = writable && ability.can("create", "Issue");
  const statuses = useIssueStatusOptions(
    workspace.slug,
    !canEdit && !canCreate,
  );
  const editor = useIssueForm(issue, canEdit, refreshReview, statuses);
  const { form, values, change, uploading } = editor;
  const busy = form.pending || uploading;
  const editing = form.dirty || busy;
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
      variant="full"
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
      secondaryActions={
        canEdit
          ? [
              {
                label: t("sub_issue.link"),
                disabled: busy,
                onAction: () => setLinking(true),
              },
            ]
          : undefined
      }
      title={issue ? `#${issue.number} · ${issue.title}` : t("details")}
    >
      <DetailLayout
        related={
          issue && (
            <>
              {issue.labels && (
                <IssueLabels
                  labels={editor.labels}
                  editable={canEdit}
                  disabled={form.pending}
                  onChange={editor.changeLabels}
                />
              )}
              <IssueRelations
                issueNumber={issue.number}
                issueId={issueId}
                editable={canEdit}
                onChanged={refreshReview}
              />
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
        {canEdit ? (
          <form
            ref={dropZone}
            id={form.formId}
            onSubmit={form.onSubmit}
            className="data-[file-drop]:bg-primary/5 data-[file-drop]:ring-primary/40 min-w-0 rounded-3xl data-[file-drop]:ring-1"
          >
            <SaveBar form={form} busy={busy} />
            <FieldSet className="min-w-0" disabled={form.pending}>
              <Card>
                <CardContent>
                  <DescriptionFields
                    title={{
                      label: t("field.title"),
                      name: "title",
                      maxLength: 240,
                      value: values.title,
                      onChange: (event) =>
                        change({ title: event.target.value }),
                    }}
                    dropZoneRef={dropZone}
                    placeholder={t("description_placeholder")}
                    value={values.description ?? ""}
                    onValueChange={(description) =>
                      change({ description: description || null })
                    }
                    disabled={form.pending}
                    resource="Issue"
                    files={editor.files}
                    onFilesChange={editor.changeFiles}
                    onUploading={editor.setUploading}
                  >
                    {issue && (
                      <PropertyBar label={t("common:detail.properties")}>
                        <IssueProperties
                          issue={issue}
                          editor={editor}
                          estimation={estimation}
                          dateTimeFormat={dateTimeFormat}
                        />
                      </PropertyBar>
                    )}
                  </DescriptionFields>
                </CardContent>
              </Card>
              {form.failed && (
                <p role="alert" className="text-destructive">
                  {t("save_failed")}
                </p>
              )}
            </FieldSet>
          </form>
        ) : (
          issue && (
            <Card>
              <CardContent>
                <div className="grid min-w-0 gap-4">
                  {issue.description && (
                    <Markdown>{issue.description}</Markdown>
                  )}
                  <PropertyList aria-label={t("common:detail.properties")}>
                    <IssueProperties
                      issue={issue}
                      editor={null}
                      estimation={estimation}
                      dateTimeFormat={dateTimeFormat}
                    />
                  </PropertyList>
                  <AttachmentList files={editor.files} />
                </div>
              </CardContent>
            </Card>
          )
        )}
        {writable && !editing && issue.status.type !== "DUPLICATE" && (
          <IssueSuggestions
            issueId={issueId}
            number={issue.number}
            editable={canEdit}
            onApplied={refreshIssue}
          />
        )}
        {writable &&
          workspace.workflowSettings?.triageEnabled &&
          issue.status.type === "TRIAGE" && (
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
                  {canEdit && !editing && (
                    <TriageActions
                      issueNumber={issue.number}
                      needsPriority={
                        workspace.workflowSettings.triageRequirePriority &&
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
          <EmbeddedIssueList
            parentId={issueId}
            parentNumber={issue.number}
            linking={linking}
            onCloseLink={() => setLinking(false)}
            editable={canEdit}
            createOptions={
              canCreate
                ? {
                    estimation,
                    statusOptions: statuses.statusOptions,
                    defaultStatusId: statuses.defaultStatusId,
                  }
                : undefined
            }
            onChanged={refreshIssue}
          />
        )}
      </DetailLayout>
    </Page>
  );
}
