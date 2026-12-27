import { useTranslation } from "react-i18next";
import { Link } from "@/components/link.js";
import { Page } from "@/components/thread-ui/page/index.js";
import { PageLayout } from "@/components/thread-ui/page-layout/index.js";
import { useSelectedWorkspaceContext } from "../contexts/selected-workspace-context.js";
import type { PageProps } from "@/components/thread-ui/page/index.js";

export function SettingsPage({
  children,
  ...props
}: Pick<PageProps, "title" | "description" | "primaryAction" | "children">) {
  const { t } = useTranslation("workspace");
  const workspace = useSelectedWorkspaceContext();
  return (
    <Page
      {...props}
      variant="compact"
      breadcrumbActions={[
        {
          label: t("settings.title"),
          render: (
            <Link
              to="/workspaces/$workspaceSlug/settings"
              params={{ workspaceSlug: workspace.slug }}
            />
          ),
        },
      ]}
    >
      <PageLayout>{children}</PageLayout>
    </Page>
  );
}
