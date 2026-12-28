import { createFileRoute } from "@tanstack/react-router";
import { useTranslation } from "react-i18next";
import { issueSearchSchema } from "@/schemas/issue-search-schema.js";
import { Page } from "@/components/thread-ui/page/index.js";

import { useAbility } from "@/contexts/ability-context.js";
import { useSelectedWorkspaceContext } from "../contexts/selected-workspace-context.js";
import { WorkspaceIssues } from "./components/workspace-issues.js";

export const Route = createFileRoute(
  "/_authenticated/workspaces/$workspaceSlug/issues/",
)({
  validateSearch: issueSearchSchema,
  component: IssuesPage,
});

function IssuesPage() {
  const { t } = useTranslation("issue");
  const workspace = useSelectedWorkspaceContext();
  const ability = useAbility();

  if (!ability.can("read", "Issue"))
    return (
      <Page variant="full" title={t("title")}>
        <p>{t("read_denied")}</p>
      </Page>
    );
  return <WorkspaceIssues key={workspace.id} route={Route} />;
}
