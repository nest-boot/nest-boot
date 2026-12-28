"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useId,
  useMemo,
  useState,
} from "react";
import { createPortal } from "react-dom";
import { MenuIcon } from "lucide-react";
import { ScrollArea } from "@base-ui/react/scroll-area";
import { useTranslation } from "react-i18next";
import { tv, twMerge } from "tailwind-variants";
import { Button } from "@/components/thread-ui/button/index.js";
import {
  Sidebar,
  SidebarHeader,
  SidebarInset,
  SidebarProvider,
  SidebarTrigger,
  useSidebar,
} from "@/components/thread-ui/sidebar/index.js";
import { ScrollBar } from "@/components/thread-ui/scroll-area/index.js";
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/thread-ui/tooltip/index.js";
import type { ComponentProps, ReactNode } from "react";

export type LayoutProps = ComponentProps<"div">;
export type LayoutSidebarProps = ComponentProps<typeof Sidebar>;
export type LayoutSidebarHeaderProps = ComponentProps<typeof SidebarHeader>;
export type LayoutSidebarLogoProps = ComponentProps<"span">;
export type LayoutSidebarTitleProps = ComponentProps<"span">;
export type LayoutContentProps = ComponentProps<"main"> & {
  toolbarAction?: ReactNode;
};

const LayoutContext = createContext<{
  defaultContentId: string;
  hasMobileNavigation: boolean;
  registerSidebar: () => () => void;
  registerContent: (id: string | undefined) => void;
} | null>(null);

const LayoutSidebarContext = createContext<{
  collapsible: boolean;
  side: "left" | "right";
} | null>(null);

function LayoutSidebarState() {
  const { isMobile, setOpenMobile } = useSidebar();
  useEffect(() => {
    if (!isMobile) setOpenMobile(false);
  }, [isMobile, setOpenMobile]);
  return null;
}

/** Application shell using the native Thread UI sidebar composition. */
export function Layout({ children, className, ...props }: LayoutProps) {
  const { t } = useTranslation("thread-ui");
  const id = useId();
  const defaultContentId = `${id}-main`;
  const [contentId, registerContent] = useState<string>();
  const [sidebarCount, setSidebarCount] = useState(0);
  const registerSidebar = useCallback(() => {
    setSidebarCount((count) => count + 1);
    return () => setSidebarCount((count) => count - 1);
  }, []);
  const hasMobileNavigation = sidebarCount > 0;
  const context = useMemo(
    () => ({
      defaultContentId,
      hasMobileNavigation,
      registerContent,
      registerSidebar,
    }),
    [defaultContentId, hasMobileNavigation, registerSidebar],
  );
  return (
    <LayoutContext.Provider value={context}>
      <SidebarProvider
        {...props}
        data-slot="layout"
        className={twMerge(
          "bg-sidebar isolate h-svh min-h-0 overflow-hidden",
          className,
        )}
      >
        <LayoutSidebarState />
        {contentId && (
          <a
            className="focus:bg-background focus:text-foreground sr-only focus:not-sr-only focus:absolute focus:top-2 focus:left-4 focus:z-50 focus:rounded-lg focus:p-3"
            href={`#${contentId}`}
            onClick={(event) => {
              event.preventDefault();
              event.currentTarget.ownerDocument
                .getElementById(contentId)
                ?.focus();
            }}
          >
            {t("layout.skipToContent", "Skip to content")}
          </a>
        )}
        {children}
      </SidebarProvider>
    </LayoutContext.Provider>
  );
}

/** Native Sidebar composition with automatic mobile navigation. */
export function LayoutSidebar(props: LayoutSidebarProps) {
  const context = useContext(LayoutContext);
  if (!context) throw new Error("LayoutSidebar must be inside Layout.");
  const { registerSidebar } = context;
  const collapsible = props.collapsible !== "none";
  useEffect(() => {
    if (collapsible) return registerSidebar();
  }, [collapsible, registerSidebar]);
  return (
    <LayoutSidebarContext.Provider
      value={{ collapsible, side: props.side ?? "left" }}
    >
      <Sidebar {...props} />
    </LayoutSidebarContext.Provider>
  );
}

/** Branding and an automatic desktop sidebar trigger. */
export function LayoutSidebarHeader({
  children,
  ...props
}: LayoutSidebarHeaderProps) {
  const { isMobile, open } = useSidebar();
  const sidebar = useContext(LayoutSidebarContext);
  const { t } = useTranslation("thread-ui");
  if (!sidebar)
    throw new Error("LayoutSidebarHeader must be inside LayoutSidebar.");
  const label = open
    ? t("layout.collapseNavigation", "Collapse navigation")
    : t("layout.expandNavigation", "Expand navigation");
  return (
    <SidebarHeader {...props}>
      <div
        className="group/sidebar-brand relative flex h-12 min-w-0 items-center gap-2.5 px-2 font-semibold group-data-[collapsible=icon]:px-0"
        data-slot="layout-sidebar-header"
      >
        {children}
        {!isMobile && sidebar.collapsible && (
          <div
            className="ml-auto size-8 shrink-0 group-data-[collapsible=icon]:absolute group-data-[collapsible=icon]:inset-0 group-data-[collapsible=icon]:m-auto group-data-[collapsible=icon]:group-has-[[data-slot=layout-sidebar-logo]]/sidebar-brand:opacity-0 group-data-[collapsible=icon]:group-has-[[data-slot=layout-sidebar-logo]]/sidebar-brand:group-hover/sidebar-brand:opacity-100 group-data-[collapsible=icon]:group-has-[[data-slot=layout-sidebar-logo]]/sidebar-brand:group-has-focus-visible/sidebar-brand:opacity-100"
            data-slot="layout-sidebar-trigger"
          >
            <Tooltip>
              <TooltipTrigger
                render={<SidebarTrigger aria-label={label} size="icon" />}
              />
              <TooltipContent side={sidebar.side === "left" ? "right" : "left"}>
                {label}
              </TooltipContent>
            </Tooltip>
          </div>
        )}
      </div>
    </SidebarHeader>
  );
}

export function LayoutSidebarLogo({
  className,
  ...props
}: LayoutSidebarLogoProps) {
  return (
    <span
      {...props}
      data-slot="layout-sidebar-logo"
      className={twMerge(
        "flex size-8 shrink-0 items-center justify-center group-data-[collapsible=icon]:group-hover/sidebar-brand:invisible group-data-[collapsible=icon]:group-has-focus-visible/sidebar-brand:invisible [&_img]:size-full [&_img]:object-contain [&_svg]:size-full",
        className,
      )}
    />
  );
}

export function LayoutSidebarTitle({
  className,
  ...props
}: LayoutSidebarTitleProps) {
  return (
    <span
      {...props}
      data-slot="layout-sidebar-title"
      className={twMerge(
        "min-w-0 flex-1 truncate group-data-[collapsible=icon]:hidden",
        className,
      )}
    />
  );
}

const TopOverlayContext = createContext<HTMLDivElement | null | undefined>(
  undefined,
);

/** Mount page controls outside the scrolling viewport, within the current main pane. */
export function LayoutTopOverlay({ children }: { children: ReactNode }) {
  const container = useContext(TopOverlayContext);
  if (container === undefined) return children;
  return container && createPortal(children, container);
}

const overlayStyles = tv({
  slots: {
    target:
      "pointer-events-none absolute inset-x-0 top-0 z-20 flex justify-center",
    pane: "max-md:[&:has([data-slot=save-bar])_[data-slot=page-header]]:invisible max-md:[&:has([data-slot=save-bar])_[data-slot=layout-content-viewport]]:scroll-pt-16 md:[&:has([data-slot=save-bar])_[data-slot=layout-content-viewport]]:scroll-pt-14",
  },
})();

function LayoutToolbar({
  navigation,
  children,
}: {
  navigation: boolean;
  children?: ReactNode;
}) {
  const { t } = useTranslation("thread-ui");
  const { toggleSidebar, openMobile } = useSidebar();
  return (
    <div
      className="*:disabled:text-muted-foreground pointer-events-none absolute right-[calc(env(safe-area-inset-right)+1rem)] bottom-[calc(env(safe-area-inset-bottom)+1rem)] left-[calc(env(safe-area-inset-left)+1rem)] z-20 flex justify-end *:pointer-events-auto *:size-11 *:rounded-full *:shadow-md *:disabled:opacity-100"
      data-slot="layout-toolbar"
    >
      {navigation && (
        <Button
          aria-expanded={openMobile}
          aria-label={t("layout.toggleNavigation", "Toggle navigation")}
          className="mr-auto"
          data-slot="layout-mobile-navigation"
          size="icon-lg"
          type="button"
          variant="outline"
          onClick={toggleSidebar}
        >
          <MenuIcon aria-hidden className="size-5" />
        </Button>
      )}
      {children}
    </div>
  );
}

/** SidebarInset main landmark with an independently scrolling viewport. */
export function LayoutContent({
  id: suppliedId,
  toolbarAction,
  className,
  children,
  onScroll,
  ...props
}: LayoutContentProps) {
  const context = useContext(LayoutContext);
  if (!context) throw new Error("LayoutContent must be inside Layout.");
  const { defaultContentId, hasMobileNavigation, registerContent } = context;
  const { isMobile } = useSidebar();
  const toolbarNavigation = isMobile && hasMobileNavigation;
  const hasToolbar = toolbarNavigation || Boolean(toolbarAction);
  const [overlay, setOverlay] = useState<HTMLDivElement | null>(null);
  const id = suppliedId ?? defaultContentId;
  useEffect(() => {
    registerContent(id);
    return () => registerContent(undefined);
  }, [id, registerContent]);
  return (
    <SidebarInset
      tabIndex={-1}
      {...props}
      id={id}
      className={twMerge(
        "bg-canvas focus-visible:ring-ring/50 min-h-0 min-w-0 overflow-hidden outline-none focus-visible:ring-2 focus-visible:ring-inset",
        overlayStyles.pane(),
        className,
      )}
    >
      <div
        data-slot="layout-top-overlay"
        ref={setOverlay}
        className={overlayStyles.target()}
      />
      {hasToolbar && (
        <LayoutToolbar navigation={toolbarNavigation}>
          {toolbarAction}
        </LayoutToolbar>
      )}
      <ScrollArea.Root className="relative min-h-0 flex-1">
        <ScrollArea.Viewport
          data-slot="layout-content-viewport"
          className={twMerge(
            "group/layout-viewport focus-visible:ring-ring/50 size-full overscroll-contain outline-none focus-visible:ring-2 focus-visible:ring-inset max-md:has-data-[slot=page-header]:scroll-pt-16",
            hasToolbar && "scroll-pb-(--toolbar-clearance)",
          )}
          onScroll={onScroll}
        >
          <ScrollArea.Content
            data-slot="layout-content-body"
            className={twMerge(
              "flex min-h-full min-w-0! flex-col",
              hasToolbar && "pb-(--toolbar-clearance)",
            )}
          >
            <TopOverlayContext.Provider value={overlay}>
              {children}
            </TopOverlayContext.Provider>
          </ScrollArea.Content>
        </ScrollArea.Viewport>
        <ScrollBar />
        <ScrollBar orientation="horizontal" />
        <ScrollArea.Corner />
      </ScrollArea.Root>
    </SidebarInset>
  );
}
