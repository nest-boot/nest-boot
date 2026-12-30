import { useMutation } from "@apollo/client/react";
import { t } from "i18next";
import { createFileRoute, redirect } from "@tanstack/react-router";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { ResourceCard } from "@/components/resource-card.js";
import { ResourceTable } from "@/components/resource-table.js";
import {
  PageLayout,
  PageLayoutSection,
} from "@/components/thread-ui/page-layout/index.js";
import { Page } from "@/components/thread-ui/page/index.js";
import { useListSort } from "@/hooks/use-list-sort.js";
import { refreshAfterMutation } from "@/lib/refresh-after-mutation.js";

import { alertDialog } from "@/components/thread-ui/alert-dialog/index.js";
import { useAbility } from "@/contexts/ability-context.js";
import { graphql } from "@/gql/index.js";
import {
  skillQuery,
  skillSearchSchema,
} from "@/schemas/skill-search-schema.js";
import { useSettingsBreadcrumbActions } from "../settings-page.js";
import { workspaceRequest } from "../../components/workspace-form.js";
import { useSelectedWorkspaceContext } from "../../contexts/selected-workspace-context.js";
import { useWorkspaceBulkActions } from "../../hooks/use-workspace-bulk-actions.js";
import { useWorkspaceDataView } from "../../hooks/use-workspace-data-view.js";
import { SkillForm } from "./skill-form.js";
import { useSkillTable } from "./skill-table.js";
import type { Skill } from "./skill-table.js";

const skillsQuery = graphql(`
  query WorkspaceAgentSkillsList(
    $first: Int
    $last: Int
    $after: String
    $before: String
    $filter: AgentSkillFilter
    $query: String
    $orderBy: AgentSkillOrder!
  ) {
    agentSkills(
      first: $first
      last: $last
      after: $after
      before: $before
      filter: $filter
      query: $query
      orderBy: $orderBy
    ) {
      edges {
        node {
          id
          name
          title
          description
          member {
            id
          }
        }
      }
      pageInfo {
        hasPreviousPage
        startCursor
        hasNextPage
        endCursor
      }
    }
  }
`);
const agentSkillDeleteMutation = graphql(`
  mutation AgentSkillDelete($id: ID!) {
    agentSkillDelete(id: $id)
  }
`);

export const Route = createFileRoute(
  "/_authenticated/workspaces/$workspaceSlug/settings/agent-skills/",
)({
  validateSearch: skillSearchSchema,
  beforeLoad: ({ context, params }) => {
    if (!context.ability.can("read", "AgentSkill"))
      throw redirect({
        to: "/workspaces/$workspaceSlug/settings",
        params,
        replace: true,
      });
    return { title: t("agent:skills.title") };
  },
  component: SkillsPage,
});

function SkillsPage() {
  const workspace = useSelectedWorkspaceContext();
  return <WorkspaceSkills key={workspace.id} />;
}

function WorkspaceSkills() {
  const { t } = useTranslation(["agent", "common"]);
  const workspace = useSelectedWorkspaceContext();
  const breadcrumbActions = useSettingsBreadcrumbActions();
  const sort = useListSort(["NAME", "TITLE"], {
    NAME: t("common:field.slug"),
  });
  const ability = useAbility();
  const [creating, setCreating] = useState(false);
  const [removeFailed, setRemoveFailed] = useState(false);
  const context = workspaceRequest(workspace.slug);
  const [agentSkillDelete, { loading: removing }] = useMutation(
    agentSkillDeleteMutation,
    { context },
  );

  const { columns, canManage, ...table } = useSkillTable({
    busy: creating || removing,
    onDelete: removeSkill,
  });
  const bulk = useWorkspaceBulkActions();
  const [bulkPending, setBulkPending] = useState(false);
  const list = useWorkspaceDataView({
    resource: "AGENT_SKILL",
    route: Route,
    search: { placeholder: t("skills.search") },
    urlPagination: true,
    getColumns: () => columns,
    sort,
    viewsDisabled: creating || removing,
    presets: (value) => [
      { id: "all", name: t("common:saved_views.all"), value },
    ],
    filters: [
      {
        type: "input",
        field: "title",
        label: t("common:field.title"),
        operators: ["$eq", "$ne"],
        maxLength: 255,
      },
      {
        type: "input",
        field: "name",
        label: t("common:field.slug"),
        operators: ["$eq", "$ne"],
        maxLength: 255,
      },
    ],
    async request(client, { context, fetchPolicy }, search) {
      const { viewId: _viewId, columns: _columns, ...criteria } = search;
      const { data, error } = await client.query({
        query: skillsQuery,
        variables: { ...criteria, query: skillQuery(search.query) },
        context,
        fetchPolicy,
      });
      if (!data) throw error ?? new Error("Missing agent skills response");
      return data.agentSkills;
    },
  });

  async function refresh() {
    await refreshAfterMutation(() => list.refresh({ firstPage: true }), {
      retryInPage: true,
    });
  }

  async function removeSkill(skill: Skill) {
    const confirmed = await alertDialog({
      title: t("skills.delete_title", { title: skill.title }),
      confirmText: t("common:action.delete"),
      cancelText: t("common:action.cancel"),
      variant: "destructive",
    });
    if (!confirmed) return;
    setRemoveFailed(false);
    try {
      await agentSkillDelete({ variables: { id: skill.id } });
      await refresh();
    } catch {
      setRemoveFailed(true);
    }
  }

  return (
    <Page
      variant="full"
      inert={bulkPending}
      aria-busy={bulkPending}
      breadcrumbActions={breadcrumbActions}
      title={t("skills.title")}
      primaryAction={
        ability.can("create", "AgentSkill") && !creating
          ? {
              label: t("common:action.create"),
              disabled: removing,
              onAction: () => setCreating(true),
            }
          : undefined
      }
    >
      <PageLayout>
        <PageLayoutSection>
          <ResourceCard>
            <ResourceTable
              label={t("skills.title")}
              view={list}
              bulkActions={{
                getJob: bulk.getJob,
                onPendingChange: setBulkPending,
                disabled: creating || removing,
                canSelect: canManage,
                actions: {
                  delete: ability.can("delete", "AgentSkill")
                    ? bulk.action("agentSkillBulkDelete")
                    : undefined,
                },
                description: () => t("common:bulk.permanent"),
              }}
              empty={t("skills.empty")}
              onResourceClick={table.onResourceClick}
              resourceActions={
                list.data.some(canManage) ? table.resourceActions : undefined
              }
              feedback={
                removeFailed && <p role="alert">{t("skills.delete_failed")}</p>
              }
            />
          </ResourceCard>
        </PageLayoutSection>
      </PageLayout>
      {creating && (
        <SkillForm
          close={() => setCreating(false)}
          saved={async () => {
            setCreating(false);
            await refresh();
          }}
        />
      )}
    </Page>
  );
}
