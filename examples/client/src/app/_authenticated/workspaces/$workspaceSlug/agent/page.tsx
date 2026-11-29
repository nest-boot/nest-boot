import { createFileRoute } from "@tanstack/react-router";
import { useTranslation } from "react-i18next";

import { Page } from "@/components/thread-ui/page";
import {
  PageLayout,
  PageLayoutSection,
} from "@/components/thread-ui/page-layout";
import { useSelectedWorkspaceContext } from "../contexts/selected-workspace-context";
import { WorkspaceConversations } from "./workspace-conversations";

export const Route = createFileRoute(
  "/_authenticated/workspaces/$workspaceSlug/agent/",
)({
  validateSearch: (search): { thread?: string } => ({
    thread: typeof search.thread === "string" ? search.thread : undefined,
  }),
  component: AgentPage,
});

function AgentPage() {
  const { t } = useTranslation("agent");
  const workspace = useSelectedWorkspaceContext();
  const { workspaceSlug } = Route.useParams();
  const { thread } = Route.useSearch();
  const navigate = Route.useNavigate();

  return (
    <Page title={t("title")}>
      <PageLayout>
        <PageLayoutSection>
          <WorkspaceConversations
            key={workspace.id}
            workspaceSlug={workspaceSlug}
            conversationId={thread}
            selectConversation={(id) =>
              void navigate({ search: { thread: id } })
            }
          />
        </PageLayoutSection>
      </PageLayout>
    </Page>
  );
}
