import {
  CircleDashed,
  FileText,
  Flag,
  FolderKanban,
  Inbox,
  KeyRound,
  LayoutDashboard,
  ListTodo,
  MessageSquare,
  Settings,
  Sparkles,
  Tags,
  User,
  Workflow,
} from "lucide-react";

import { linkOptions, useParams } from "@tanstack/react-router";
import { useTranslation } from "react-i18next";
import { useAbility } from "@/contexts/ability-context";
import {
  SidebarContent,
  SidebarGroup,
  SidebarGroupContent,
  SidebarGroupLabel,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
  useSidebar,
} from "@/components/ui/sidebar";
import { Link } from "@/components/link";
import { AppSidebar } from "../../../components/app-sidebar";

import type { LinkProps } from "@tanstack/react-router";
import type { ComponentProps, ComponentType, FC } from "react";

type SidebarItem = {
  title: string;
  icon: ComponentType<{ className?: string }>;
  link: LinkProps;
};

export const WorkspaceSidebar: FC<ComponentProps<typeof AppSidebar>> = ({
  ...props
}) => {
  const { t } = useTranslation();
  const workspaceSlug = useParams({
    from: "/_authenticated/workspaces/$workspaceSlug",
    select: (params) => params.workspaceSlug,
  });
  const { setOpenMobile } = useSidebar();
  const ability = useAbility();

  const sidebarGroups: Array<{
    title: string;
    items: Array<SidebarItem>;
  }> = [
    {
      title: t("common:overview.workspace"),
      items: [
        {
          title: t("common:overview.title"),
          icon: LayoutDashboard,
          link: linkOptions({
            to: "/workspaces/$workspaceSlug",
            params: { workspaceSlug },
            activeOptions: { exact: true },
          }),
        },
        ...(ability.can("read", "Project")
          ? [
              {
                title: t("project:title"),
                icon: FolderKanban,
                link: linkOptions({
                  to: "/workspaces/$workspaceSlug/projects",
                  params: { workspaceSlug },
                }),
              },
            ]
          : []),
        ...(ability.can("read", "Issue")
          ? [
              {
                title: t("issue:title"),
                icon: ListTodo,
                link: linkOptions({
                  to: "/workspaces/$workspaceSlug/issues",
                  params: { workspaceSlug },
                }),
              },
            ]
          : []),
        ...(ability.can("read", "Cycle")
          ? [
              {
                title: t("cycle:title"),
                icon: CircleDashed,
                link: linkOptions({
                  to: "/workspaces/$workspaceSlug/cycles",
                  params: { workspaceSlug },
                }),
              },
            ]
          : []),
        ...(ability.can("read", "Issue") && ability.can("read", "IssueStatus")
          ? [
              {
                title: t("issue:status_triage"),
                icon: Inbox,
                link: linkOptions({
                  to: "/workspaces/$workspaceSlug/triage",
                  params: { workspaceSlug },
                }),
              },
            ]
          : []),
        ...(ability.can("read", "IssueLabel")
          ? [
              {
                title: t("issue:label_settings.title"),
                icon: Tags,
                link: linkOptions({
                  to: "/workspaces/$workspaceSlug/issue-labels",
                  params: { workspaceSlug },
                }),
              },
            ]
          : []),
        ...(ability.can("read", "IssueStatus")
          ? [
              {
                title: t("issue:status_settings.title"),
                icon: Workflow,
                link: linkOptions({
                  to: "/workspaces/$workspaceSlug/issue-statuses",
                  params: { workspaceSlug },
                }),
              },
            ]
          : []),
        ...(ability.can("read", "ProjectStatus")
          ? [
              {
                title: t("project:status_settings.title"),
                icon: Flag,
                link: linkOptions({
                  to: "/workspaces/$workspaceSlug/project-statuses",
                  params: { workspaceSlug },
                }),
              },
            ]
          : []),
        ...(ability.can("read", "ProjectLabel")
          ? [
              {
                title: t("project:label_settings.title"),
                icon: Tags,
                link: linkOptions({
                  to: "/workspaces/$workspaceSlug/project-labels",
                  params: { workspaceSlug },
                }),
              },
            ]
          : []),
        ...(ability.can("read", "WorkspaceFile")
          ? [
              {
                title: t("file:title"),
                icon: FileText,
                link: linkOptions({
                  to: "/workspaces/$workspaceSlug/files",
                  params: { workspaceSlug },
                }),
              },
            ]
          : []),
        ...(ability.can("read", "AgentSkill")
          ? [
              {
                title: t("agent:skills.title"),
                icon: Sparkles,
                link: linkOptions({
                  to: "/workspaces/$workspaceSlug/agent-skills",
                  params: { workspaceSlug },
                }),
              },
            ]
          : []),
        {
          title: t("agent:title"),
          icon: MessageSquare,
          link: linkOptions({
            to: "/workspaces/$workspaceSlug/agent",
            params: { workspaceSlug },
            search: {},
          }),
        },
        ...(ability.can("read", "WorkspaceApiKey")
          ? [
              {
                title: t("sidebar:navigation.api_keys"),
                icon: KeyRound,
                link: linkOptions({
                  to: "/workspaces/$workspaceSlug/api-keys",
                  params: { workspaceSlug },
                }),
              },
            ]
          : []),
        ...(ability.can("read", "WorkspaceMember")
          ? [
              {
                title: t("sidebar:navigation.members"),
                icon: User,
                link: linkOptions({
                  to: "/workspaces/$workspaceSlug/members",
                  params: { workspaceSlug },
                }),
              },
            ]
          : []),
        {
          title: t("sidebar:navigation.settings"),
          icon: Settings,
          link: linkOptions({
            to: "/workspaces/$workspaceSlug/settings",
            params: { workspaceSlug },
          }),
        },
      ],
    },
  ];

  return (
    <AppSidebar {...props}>
      <SidebarContent>
        {sidebarGroups.map((group) => (
          <SidebarGroup key={group.title}>
            <SidebarGroupLabel>{group.title}</SidebarGroupLabel>

            <SidebarGroupContent>
              <SidebarMenu>
                {group.items.map((item) => (
                  <SidebarMenuItem key={item.title}>
                    <SidebarMenuButton
                      tooltip={item.title}
                      render={
                        <Link
                          {...item.link}
                          onClick={() => setOpenMobile(false)}
                        >
                          <item.icon />
                          <span>{item.title}</span>
                        </Link>
                      }
                    />
                  </SidebarMenuItem>
                ))}
              </SidebarMenu>
            </SidebarGroupContent>
          </SidebarGroup>
        ))}
      </SidebarContent>
    </AppSidebar>
  );
};
