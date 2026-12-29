import { useTranslation } from "react-i18next";
import { Link } from "@/components/link.js";
import { Page } from "@/components/thread-ui/page/index.js";
import { PageLayout } from "@/components/thread-ui/page-layout/index.js";
import { useSelectedWorkspaceContext } from "../contexts/selected-workspace-context.js";
import type { PageProps } from "@/components/thread-ui/page/index.js";

export function useSettingsBreadcrumbActions() {
  const { t } = useTranslation("workspace");
  const { slug: workspaceSlug } = useSelectedWorkspaceContext();
  return [
    {
      label: t("settings.title"),
      render: (
        <Link
          to="/workspaces/$workspaceSlug/settings"
          params={{ workspaceSlug }}
        />
      ),
    },
  ];
}

export function SettingsPage({
  children,
  variant = "compact",
  ...props
}: Pick<
  PageProps,
  | "title"
  | "description"
  | "primaryAction"
  | "secondaryActions"
  | "variant"
  | "children"
>) {
  const breadcrumbActions = useSettingsBreadcrumbActions();
  return (
    <Page {...props} variant={variant} breadcrumbActions={breadcrumbActions}>
      <PageLayout>{children}</PageLayout>
    </Page>
  );
}
