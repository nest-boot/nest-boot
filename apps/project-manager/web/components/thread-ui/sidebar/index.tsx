"use client";

import { tv } from "tailwind-variants";
import { useTranslation } from "react-i18next";
import { mergeProps } from "@base-ui/react/merge-props";
import { useRender } from "@base-ui/react/use-render";
import { PanelLeftIcon } from "lucide-react";
import { mergeClassName } from "@/components/thread-ui/common/index.js";

import { Button } from "@/components/thread-ui/button/index.js";
import { InputControl as Input } from "@/components/thread-ui/input/index.js";
import { Separator } from "@/components/thread-ui/separator/index.js";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "@/components/thread-ui/sheet/index.js";
import { SidebarProvider, useSidebar } from "./provider.js";
import type * as React from "react";

const SIDEBAR_WIDTH_MOBILE = "18rem";

const sidebarVariants = tv({
  base: "flex h-full w-(--sidebar-width) flex-col bg-sidebar text-sidebar-foreground",
});
const sidebarSheetContentVariants = tv({
  base: "w-(--sidebar-width) bg-sidebar p-0 text-sidebar-foreground [&>button]:hidden",
});
const visuallyHiddenVariants = tv({ base: "sr-only" });
const sidebarMobileContentVariants = tv({
  base: "flex h-full w-full flex-col",
});
const sidebarDesktopVariants = tv({
  base: "group peer hidden text-sidebar-foreground md:block",
});
const sidebarGapVariants = tv({
  base: "relative w-(--sidebar-width) bg-transparent transition-[width] duration-200 ease-linear group-data-[collapsible=offcanvas]:w-0 group-data-[side=right]:rotate-180",
  variants: {
    inset: {
      true: "group-data-[collapsible=icon]:w-[calc(var(--sidebar-width-icon)+(--spacing(4)))]",
      false: "group-data-[collapsible=icon]:w-(--sidebar-width-icon)",
    },
  },
  defaultVariants: { inset: false },
});
const sidebarPanelVariants = tv({
  base: "fixed inset-y-0 z-10 hidden h-svh w-(--sidebar-width) transition-[left,right,width] duration-200 ease-linear data-[side=left]:left-0 data-[side=left]:group-data-[collapsible=offcanvas]:left-[calc(var(--sidebar-width)*-1)] data-[side=right]:right-0 data-[side=right]:group-data-[collapsible=offcanvas]:right-[calc(var(--sidebar-width)*-1)] md:flex",
  variants: {
    inset: {
      true: "p-2 group-data-[collapsible=icon]:w-[calc(var(--sidebar-width-icon)+(--spacing(4))+2px)]",
      false:
        "group-data-[collapsible=icon]:w-(--sidebar-width-icon) group-data-[side=left]:border-r group-data-[side=right]:border-l",
    },
  },
  defaultVariants: { inset: false },
});
const sidebarSurfaceVariants = tv({
  base: "flex size-full flex-col bg-sidebar group-data-[variant=floating]:rounded-2xl group-data-[variant=floating]:shadow-sm group-data-[variant=floating]:ring-1 group-data-[variant=floating]:ring-sidebar-border",
});
const sidebarRailVariants = tv({
  base: "absolute inset-y-0 z-20 hidden w-4 transition-all ease-linear group-data-[side=left]:-right-4 group-data-[side=right]:left-0 after:absolute after:inset-y-0 after:start-1/2 after:w-[2px] hover:after:bg-sidebar-border sm:flex ltr:-translate-x-1/2 rtl:-translate-x-1/2 in-data-[side=left]:cursor-w-resize in-data-[side=right]:cursor-e-resize [[data-side=left][data-state=collapsed]_&]:cursor-e-resize [[data-side=right][data-state=collapsed]_&]:cursor-w-resize group-data-[collapsible=offcanvas]:translate-x-0 group-data-[collapsible=offcanvas]:after:left-full hover:group-data-[collapsible=offcanvas]:bg-sidebar [[data-side=left][data-collapsible=offcanvas]_&]:-right-2 [[data-side=right][data-collapsible=offcanvas]_&]:-left-2",
});
const sidebarInsetVariants = tv({
  base: "relative flex w-full flex-1 flex-col bg-background md:peer-data-[variant=inset]:m-2 md:peer-data-[variant=inset]:ml-0 md:peer-data-[variant=inset]:rounded-2xl md:peer-data-[variant=inset]:shadow-sm md:peer-data-[variant=inset]:peer-data-[state=collapsed]:ml-2",
});
const sidebarInputVariants = tv({ base: "h-8 w-full bg-input/50 shadow-none" });
const sidebarHeaderVariants = tv({
  base: "flex flex-col gap-2 p-2 [--radius:var(--radius-xl)]",
});
const sidebarFooterVariants = tv({ base: "flex flex-col gap-2 p-2" });
const sidebarSeparatorVariants = tv({ base: "mx-2 w-auto bg-sidebar-border" });
const sidebarContentVariants = tv({
  base: "no-scrollbar flex min-h-0 flex-1 flex-col gap-2 overflow-auto [--radius:var(--radius-xl)] group-data-[collapsible=icon]:overflow-hidden",
});
const sidebarGroupVariants = tv({
  base: "relative flex w-full min-w-0 flex-col p-2",
});
const sidebarGroupLabelVariants = tv({
  base: "flex h-8 shrink-0 items-center rounded-xl px-3 text-xs font-medium text-sidebar-foreground/70 ring-sidebar-ring outline-hidden transition-[margin,opacity] duration-200 ease-linear group-data-[collapsible=icon]:-mt-8 group-data-[collapsible=icon]:opacity-0 focus-visible:ring-3 [&>svg]:size-4 [&>svg]:shrink-0",
});
const sidebarGroupActionVariants = tv({
  base: "absolute top-3.5 right-3 flex aspect-square w-5 items-center justify-center rounded-xl p-0 text-sidebar-foreground ring-sidebar-ring outline-hidden transition-transform group-data-[collapsible=icon]:hidden after:absolute after:-inset-2 hover:bg-sidebar-accent hover:text-sidebar-accent-foreground focus-visible:ring-3 md:after:hidden [&>svg]:size-4 [&>svg]:shrink-0",
});
const sidebarGroupContentVariants = tv({ base: "w-full text-sm" });
function Sidebar({
  side = "left",
  variant = "sidebar",
  collapsible = "offcanvas",
  className,
  children,
  dir,
  ...props
}: React.ComponentProps<"div"> & {
  side?: "left" | "right";
  variant?: "sidebar" | "floating" | "inset";
  collapsible?: "offcanvas" | "icon" | "none";
}) {
  const { t } = useTranslation("thread-ui");
  const { isMobile, state, openMobile, setOpenMobile } = useSidebar();

  if (collapsible === "none") {
    return (
      <div
        className={sidebarVariants({ className })}
        data-slot="sidebar"
        {...props}
      >
        {children}
      </div>
    );
  }

  if (isMobile) {
    return (
      <Sheet open={openMobile} onOpenChange={setOpenMobile}>
        <SheetContent
          {...props}
          className={sidebarSheetContentVariants({ className })}
          data-mobile="true"
          data-sidebar="sidebar"
          data-slot="sidebar"
          dir={dir}
          side={side}
          style={
            {
              "--sidebar-width": SIDEBAR_WIDTH_MOBILE,
              ...props.style,
            } as React.CSSProperties
          }
        >
          <SheetHeader className={visuallyHiddenVariants()}>
            <SheetTitle>
              {props["aria-label"] ?? t("primitives.sidebar", "Sidebar")}
            </SheetTitle>
            <SheetDescription>
              {t(
                "primitives.sidebarDescription",
                "Displays the mobile sidebar.",
              )}
            </SheetDescription>
          </SheetHeader>
          <div className={sidebarMobileContentVariants()}>{children}</div>
        </SheetContent>
      </Sheet>
    );
  }

  return (
    <div
      className={sidebarDesktopVariants()}
      data-collapsible={state === "collapsed" ? collapsible : ""}
      data-side={side}
      data-slot="sidebar"
      data-state={state}
      data-variant={variant}
    >
      {/* This is what handles the sidebar gap on desktop */}
      <div
        className={sidebarGapVariants({ inset: variant !== "sidebar" })}
        data-slot="sidebar-gap"
      />
      <div
        data-side={side}
        data-slot="sidebar-container"
        className={sidebarPanelVariants({
          inset: variant !== "sidebar",
          className,
        })}
        {...props}
      >
        <div
          className={sidebarSurfaceVariants()}
          data-sidebar="sidebar"
          data-slot="sidebar-inner"
        >
          {children}
        </div>
      </div>
    </div>
  );
}

function SidebarTrigger({
  className,
  onClick,
  ...props
}: React.ComponentProps<typeof Button>) {
  const { t } = useTranslation("thread-ui");
  const { toggleSidebar } = useSidebar();

  return (
    <Button
      className={className}
      data-sidebar="trigger"
      data-slot="sidebar-trigger"
      size="icon-sm"
      variant="ghost"
      onClick={(event) => {
        onClick?.(event);
        toggleSidebar();
      }}
      {...props}
    >
      <PanelLeftIcon />
      <span className={visuallyHiddenVariants()}>
        {t("primitives.toggleSidebar", "Toggle Sidebar")}
      </span>
    </Button>
  );
}

function SidebarRail({ className, ...props }: React.ComponentProps<"button">) {
  const { t } = useTranslation("thread-ui");
  const { toggleSidebar } = useSidebar();

  return (
    <button
      aria-label={t("primitives.toggleSidebar", "Toggle Sidebar")}
      className={sidebarRailVariants({ className })}
      data-sidebar="rail"
      data-slot="sidebar-rail"
      tabIndex={-1}
      title={t("primitives.toggleSidebar", "Toggle Sidebar")}
      onClick={toggleSidebar}
      {...props}
    />
  );
}

function SidebarInset({ className, ...props }: React.ComponentProps<"main">) {
  return (
    <main
      className={sidebarInsetVariants({ className })}
      data-slot="sidebar-inset"
      {...props}
    />
  );
}

function SidebarInput({
  className,
  ...props
}: React.ComponentProps<typeof Input>) {
  return (
    <Input
      className={sidebarInputVariants({ className })}
      data-sidebar="input"
      data-slot="sidebar-input"
      {...props}
    />
  );
}

function SidebarHeader({ className, ...props }: React.ComponentProps<"div">) {
  return (
    <div
      className={sidebarHeaderVariants({ className })}
      data-sidebar="header"
      data-slot="sidebar-header"
      {...props}
    />
  );
}

function SidebarFooter({ className, ...props }: React.ComponentProps<"div">) {
  return (
    <div
      className={sidebarFooterVariants({ className })}
      data-sidebar="footer"
      data-slot="sidebar-footer"
      {...props}
    />
  );
}

function SidebarSeparator({
  className,
  ...props
}: React.ComponentProps<typeof Separator>) {
  return (
    <Separator
      className={mergeClassName(sidebarSeparatorVariants(), className)}
      data-sidebar="separator"
      data-slot="sidebar-separator"
      {...props}
    />
  );
}

function SidebarContent({ className, ...props }: React.ComponentProps<"div">) {
  return (
    <div
      className={sidebarContentVariants({ className })}
      data-sidebar="content"
      data-slot="sidebar-content"
      {...props}
    />
  );
}

function SidebarGroup({ className, ...props }: React.ComponentProps<"div">) {
  return (
    <div
      className={sidebarGroupVariants({ className })}
      data-sidebar="group"
      data-slot="sidebar-group"
      {...props}
    />
  );
}

function SidebarGroupLabel({
  className,
  render,
  ...props
}: useRender.ComponentProps<"div"> & React.ComponentProps<"div">) {
  return useRender({
    defaultTagName: "div",
    props: mergeProps<"div">(
      {
        className: sidebarGroupLabelVariants({ className }),
      },
      props,
    ),
    render,
    state: {
      slot: "sidebar-group-label",
      sidebar: "group-label",
    },
  });
}

function SidebarGroupAction({
  className,
  render,
  ...props
}: useRender.ComponentProps<"button"> & React.ComponentProps<"button">) {
  return useRender({
    defaultTagName: "button",
    props: mergeProps<"button">(
      {
        className: sidebarGroupActionVariants({ className }),
      },
      props,
    ),
    render,
    state: {
      slot: "sidebar-group-action",
      sidebar: "group-action",
    },
  });
}

function SidebarGroupContent({
  className,
  ...props
}: React.ComponentProps<"div">) {
  return (
    <div
      className={sidebarGroupContentVariants({ className })}
      data-sidebar="group-content"
      data-slot="sidebar-group-content"
      {...props}
    />
  );
}

export {
  Sidebar,
  SidebarContent,
  SidebarFooter,
  SidebarGroup,
  SidebarGroupAction,
  SidebarGroupContent,
  SidebarGroupLabel,
  SidebarHeader,
  SidebarInput,
  SidebarInset,
  SidebarProvider,
  SidebarRail,
  SidebarSeparator,
  SidebarTrigger,
  useSidebar,
};

export {
  SidebarMenu,
  SidebarMenuAction,
  SidebarMenuBadge,
  SidebarMenuButton,
  SidebarMenuItem,
  SidebarMenuSkeleton,
  SidebarMenuSub,
  SidebarMenuSubButton,
  SidebarMenuSubItem,
} from "./menu.js";
