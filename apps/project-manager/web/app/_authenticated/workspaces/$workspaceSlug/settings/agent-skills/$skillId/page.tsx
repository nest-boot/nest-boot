import { useQuery } from "@apollo/client/react";
import { createFileRoute, redirect } from "@tanstack/react-router";
import { useTranslation } from "react-i18next";
import { Link } from "@/components/link.js";
import { QueryLoading, QueryReadError } from "@/components/query-feedback.js";
import { Empty } from "@/components/thread-ui/empty/index.js";
import { Page } from "@/components/thread-ui/page/index.js";
import {
  PageLayout,
  PageLayoutSection,
} from "@/components/thread-ui/page-layout/index.js";
import { graphql } from "@/gql/index.js";
import { workspaceRequest } from "../../../components/workspace-form.js";
import { useSelectedWorkspaceContext } from "../../../contexts/selected-workspace-context.js";
import { SkillForm } from "../skill-form.js";
import { useSkillSearch } from "../skill-search.js";

const query = graphql(`
  query WorkspaceAgentSkill($id: ID!) {
    agentSkill(id: $id) {
      id
      name
      title
      description
      instructions
      member {
        id
      }
    }
  }
`);

export const Route = createFileRoute(
  "/_authenticated/workspaces/$workspaceSlug/settings/agent-skills/$skillId/",
)({
  beforeLoad: ({ context, params }) => {
    if (!context.ability.can("read", "AgentSkill"))
      throw redirect({
        to: "/workspaces/$workspaceSlug/settings",
        params: { workspaceSlug: params.workspaceSlug },
        replace: true,
      });
  },
  component: SkillPage,
});

function SkillPage() {
  const { t } = useTranslation("agent");
  const { skillId } = Route.useParams();
  const workspace = useSelectedWorkspaceContext();
  const { search } = useSkillSearch();
  const { data, loading, error, refetch } = useQuery(query, {
    context: workspaceRequest(workspace.slug),
    variables: { id: skillId },
    fetchPolicy: "no-cache",
  });
  const skill = data?.agentSkill;
  return (
    <Page
      variant="compact"
      title={skill?.title ?? t("skills.title")}
      breadcrumbActions={[
        {
          label: t("skills.title"),
          render: (
            <Link
              to="/workspaces/$workspaceSlug/settings/agent-skills"
              params={{ workspaceSlug: workspace.slug }}
              search={search}
            />
          ),
        },
      ]}
    >
      <PageLayout>
        <PageLayoutSection>
          {error ? (
            <QueryReadError retry={refetch} />
          ) : skill ? (
            <SkillForm
              key={workspace.id + skill.id}
              skill={skill}
              saved={async () => {
                await refetch();
              }}
            />
          ) : loading ? (
            <QueryLoading />
          ) : (
            <Empty title={t("skills.not_found")} />
          )}
        </PageLayoutSection>
      </PageLayout>
    </Page>
  );
}
