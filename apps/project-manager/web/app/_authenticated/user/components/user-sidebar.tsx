import {
  Boxes,
  CircleUserRound,
  KeyRound,
  LayoutDashboard,
  LockKeyhole,
} from "lucide-react";
import { useTranslation } from "react-i18next";

import { linkOptions } from "@tanstack/react-router";
import { useAbility } from "@/contexts/ability-context";
import { Link } from "@/components/link";
import {
  SidebarContent,
  SidebarGroup,
  SidebarGroupContent,
  SidebarGroupLabel,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
  useSidebar,
} from "@/components/thread-ui/sidebar/index.js";
import { AppSidebar } from "../../components/app-sidebar";

import type { ComponentProps, ComponentType, FC } from "react";
import type { LinkProps } from "@tanstack/react-router";

type SidebarItem = {
  title: string;
  icon: ComponentType<{ className?: string }>;
  link: LinkProps;
  visible?: boolean;
};

export const UserSidebar: FC<ComponentProps<typeof AppSidebar>> = (props) => {
  const { t } = useTranslation();
  const { setOpenMobile } = useSidebar();
  const ability = useAbility();
  const items: Array<SidebarItem> = [
    {
      title: t("common:overview.title"),
      icon: LayoutDashboard,
      link: linkOptions({ to: "/user", activeOptions: { exact: true } }),
    },
    {
      title: t("user:profile.title"),
      icon: CircleUserRound,
      link: linkOptions({ to: "/user/profile" }),
    },
    {
      title: t("api-key:title"),
      icon: KeyRound,
      link: linkOptions({ to: "/user/api-keys" }),
      visible: ability.can("read", "UserApiKey"),
    },
    {
      title: t("user:menu.security"),
      icon: LockKeyhole,
      link: linkOptions({ to: "/user/security" }),
    },
    {
      title: t("user:workspaces.title"),
      icon: Boxes,
      link: linkOptions({ to: "/user/workspaces" }),
    },
  ];

  return (
    <AppSidebar {...props}>
      <SidebarContent>
        <SidebarGroup>
          <SidebarGroupLabel>{t("user:menu.title")}</SidebarGroupLabel>
          <SidebarGroupContent>
            <SidebarMenu>
              {items
                .filter((item) => item.visible !== false)
                .map((item) => (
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
      </SidebarContent>
    </AppSidebar>
  );
};
