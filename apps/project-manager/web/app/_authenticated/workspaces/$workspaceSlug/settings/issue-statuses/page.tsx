import { useMutation, useQuery } from "@apollo/client/react";
import { createFileRoute } from "@tanstack/react-router";
import { useTranslation } from "react-i18next";
import { PageLayoutSection } from "@/components/thread-ui/page-layout/index.js";
import { QueryReadError } from "@/components/query-feedback.js";
import { useAbility } from "@/contexts/ability-context.js";
import { graphql } from "@/gql/index.js";
import { IssueStatusType } from "@/gql/graphql.js";
import { SettingsPage } from "../settings-page.js";
import { StatusList } from "../status-list.js";
import { workspaceRequest } from "../../components/workspace-form.js";
import { useSelectedWorkspaceContext } from "../../contexts/selected-workspace-context.js";
import {
  issueStatusColor,
  useIssueStatusName,
} from "../../issues/components/use-issue-status-name.js";

const issueStatusesQuery = graphql(`
  query WorkspaceIssueStatusesForSettings(
    $withCounts: Boolean!
    $withDefault: Boolean!
  ) {
    selectedWorkspace {
      id
      settings @include(if: $withDefault) {
        defaultIssueStatus {
          id
        }
      }
      issueStatuses(first: 50, includeArchived: true) {
        edges {
          node {
            id
            name
            usage: issuesCount @include(if: $withCounts) {
              count
              precision
            }
            color
            description
            archivedAt
            type
          }
        }
      }
    }
  }
`);

const defaultIssueStatusMutation = graphql(`
  mutation WorkspaceDefaultIssueStatusUpdate($id: ID!) {
    workspaceSettingsUpdate(input: { defaultIssueStatusId: $id }) {
      settings {
        defaultIssueStatus {
          id
        }
      }
    }
  }
`);

const issueStatusCreateMutation = graphql(`
  mutation IssueStatusCreate($input: IssueStatusCreateInput!) {
    issueStatusCreate(input: $input) {
      id
    }
  }
`);

const issueStatusUpdateMutation = graphql(`
  mutation IssueStatusUpdate($id: ID!, $input: IssueStatusUpdateInput!) {
    issueStatusUpdate(id: $id, input: $input) {
      id
    }
  }
`);

const issueStatusMoveMutation = graphql(`
  mutation IssueStatusMove($id: ID!, $input: IssueStatusMoveInput!) {
    issueStatusMove(id: $id, input: $input) {
      id
    }
  }
`);

const issueStatusArchiveMutation = graphql(`
  mutation IssueStatusArchive($id: ID!) {
    issueStatusArchive(id: $id) {
      id
    }
  }
`);

const issueStatusUnarchiveMutation = graphql(`
  mutation IssueStatusUnarchive($id: ID!) {
    issueStatusUnarchive(id: $id) {
      id
    }
  }
`);

export const Route = createFileRoute(
  "/_authenticated/workspaces/$workspaceSlug/settings/issue-statuses/",
)({
  component: IssueStatusesPage,
});

function IssueStatusesPage() {
  const { t } = useTranslation("issue");
  const ability = useAbility();
  const workspace = useSelectedWorkspaceContext();

  if (!ability.can("read", "IssueStatus"))
    return (
      <SettingsPage title={t("status_settings.title")}>
        <PageLayoutSection>
          <p>{t("status_settings.read_denied")}</p>
        </PageLayoutSection>
      </SettingsPage>
    );
  return (
    <WorkspaceIssueStatusSettings
      key={workspace.id}
      canEdit={ability.can("write", "IssueStatus")}
    />
  );
}

function WorkspaceIssueStatusSettings({ canEdit }: { canEdit: boolean }) {
  const { t } = useTranslation(["issue", "common"]);
  const workspace = useSelectedWorkspaceContext();
  const context = workspaceRequest(workspace.slug);
  const ability = useAbility();
  const [makeDefault] = useMutation(defaultIssueStatusMutation, { context });
  const { data, error, loading, refetch } = useQuery(issueStatusesQuery, {
    context,
    variables: {
      withCounts: ability.can("read", "Issue"),
      withDefault: ability.can("read", "Cycle"),
    },
    fetchPolicy: "no-cache",
  });
  const [issueStatusCreate] = useMutation(issueStatusCreateMutation, {
    context,
  });
  const [issueStatusUpdate] = useMutation(issueStatusUpdateMutation, {
    context,
  });
  const [issueStatusMove] = useMutation(issueStatusMoveMutation, { context });
  const [issueStatusArchive] = useMutation(issueStatusArchiveMutation, {
    context,
  });
  const [issueStatusUnarchive] = useMutation(issueStatusUnarchiveMutation, {
    context,
  });
  const statusName = useIssueStatusName();
  const categoryOptions = [
    { value: IssueStatusType.TRIAGE, label: t("status.triage") },
    { value: IssueStatusType.BACKLOG, label: t("status.backlog") },
    { value: IssueStatusType.UNSTARTED, label: t("status_settings.unstarted") },
    { value: IssueStatusType.STARTED, label: t("status_settings.started") },
    { value: IssueStatusType.COMPLETED, label: t("status_settings.completed") },
    { value: IssueStatusType.CANCELED, label: t("status.canceled") },
    { value: IssueStatusType.DUPLICATE, label: t("status.duplicate") },
  ];
  return (
    <SettingsPage
      title={t("status_settings.title")}
      description={t("status_settings.hint")}
    >
      <PageLayoutSection>
        {loading && !data && <p role="status">{t("common:query.loading")}</p>}
        {error && <QueryReadError retry={refetch} />}
        {data?.selectedWorkspace && (
          <StatusList<IssueStatusType>
            kind="issue"
            canEdit={canEdit}
            categories={categoryOptions}
            defaultStatusId={
              data.selectedWorkspace.settings?.defaultIssueStatus.id
            }
            onMakeDefault={
              canEdit && ability.can("write", "Cycle")
                ? (id) => makeDefault({ variables: { id } })
                : undefined
            }
            statuses={data.selectedWorkspace.issueStatuses.edges.map(
              ({ node }) => ({
                ...node,
                label: statusName(node),
                color: issueStatusColor(node),
              }),
            )}
            refetch={refetch}
            onSave={async (id, type, input) => {
              if (id) await issueStatusUpdate({ variables: { id, input } });
              else
                await issueStatusCreate({
                  variables: { input: { ...input, type } },
                });
            }}
            onMove={(id, input) =>
              issueStatusMove({ variables: { id, input } })
            }
            onArchive={(id, archived) =>
              archived
                ? issueStatusUnarchive({ variables: { id } })
                : issueStatusArchive({ variables: { id } })
            }
          />
        )}
      </PageLayoutSection>
    </SettingsPage>
  );
}
