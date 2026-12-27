"use client";

import { Button as ButtonPrimitive } from "@base-ui/react/button";
import { cva } from "class-variance-authority";
import { MoreHorizontalIcon } from "lucide-react";
import { Children, isValidElement } from "react";
import { useTranslation } from "react-i18next";
import { Button } from "@/components/thread-ui/button/index.js";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu.js";
import { useIsMobile } from "@/hooks/use-mobile.js";
import { cn } from "@/lib/utils.js";
import { PageTitle } from "./page-title.js";
import { BreadcrumbAction, BreadcrumbActions } from "./breadcrumb-actions.js";
import {
  PageNextAction,
  PagePagination,
  PagePreviousAction,
} from "./pagination.js";
import type {
  AriaAttributes,
  ComponentProps,
  FC,
  ReactElement,
  ReactNode,
} from "react";
import type { VariantProps } from "class-variance-authority";
import type { BreadcrumbActionProps } from "./breadcrumb-actions.js";
import type { PagePaginationActionProps } from "./pagination.js";

import type { DataAttributes } from "@/components/thread-ui/common/index.js";

const pageVariants = cva(
  "mx-auto flex min-h-min w-full min-w-0 flex-1 flex-col @container/page",
  {
    variants: {
      variant: {
        full: "w-full",
        default: "max-w-5xl",
        compact: "max-w-2xl",
      },
    },
    defaultVariants: {
      variant: "default",
    },
  },
);

export type PagePrimaryActionConfig = Omit<
  PagePrimaryActionProps,
  "children" | "onClick"
> & {
  label: ReactNode;
  icon?: ReactNode;
  onAction?: () => void;
};

export type PageSecondaryActionConfig = Omit<
  PageSecondaryActionProps,
  "children"
> & {
  key?: string;
  label: ReactNode;
};

export type PageBreadcrumbActionConfig = Omit<
  BreadcrumbActionProps,
  "children" | "onClick"
> & {
  key?: string;
  label: ReactNode;
  onAction?: () => void;
};

export type PagePaginationActionConfig = Omit<
  PagePaginationActionProps,
  "onClick"
> & {
  onAction?: () => void;
};

export interface PagePaginationActionsConfig {
  previous?: PagePaginationActionConfig;
  next?: PagePaginationActionConfig;
}

export type PageProps = Omit<ComponentProps<"div">, "title"> &
  VariantProps<typeof pageVariants> & {
    title?: ReactNode;
    description?: ReactNode;
    breadcrumbActions?: Array<PageBreadcrumbActionConfig>;
    primaryAction?: PagePrimaryActionConfig;
    secondaryActions?: Array<PageSecondaryActionConfig>;
    paginationActions?: PagePaginationActionsConfig;
  };

export const Page: FC<PageProps> = ({
  children,
  className,
  variant,
  title,
  description,
  breadcrumbActions,
  primaryAction,
  secondaryActions,
  paginationActions,
  ...props
}) => {
  const configured =
    title !== undefined ||
    description !== undefined ||
    breadcrumbActions !== undefined ||
    primaryAction !== undefined ||
    secondaryActions !== undefined ||
    paginationActions !== undefined;
  const hasPagination = Boolean(
    paginationActions?.previous || paginationActions?.next,
  );
  const hasActions = Boolean(
    primaryAction || secondaryActions?.length || hasPagination,
  );
  const hasHeader =
    title != null ||
    description != null ||
    Boolean(breadcrumbActions?.length) ||
    hasActions;
  const {
    label: primaryLabel,
    icon: primaryIcon,
    onAction: onPrimaryAction,
    ...primaryProps
  } = primaryAction ?? {};
  const { onAction: onPrevious, ...previousProps } =
    paginationActions?.previous ?? {};
  const { onAction: onNext, ...nextProps } = paginationActions?.next ?? {};

  return (
    <div
      className="flex min-h-min w-full min-w-0 flex-1 flex-col p-4"
      data-slot="page-wrapper"
    >
      <div
        className={cn(pageVariants({ variant }), className)}
        data-slot="page"
        {...props}
      >
        {configured ? (
          <>
            {hasHeader && (
              <PageHeader>
                {Boolean(breadcrumbActions?.length) && (
                  <BreadcrumbActions>
                    {breadcrumbActions?.map(
                      ({ key, label, onAction, ...action }, index) => (
                        <BreadcrumbAction
                          key={key ?? index}
                          {...action}
                          onClick={onAction}
                        >
                          {label}
                        </BreadcrumbAction>
                      ),
                    )}
                  </BreadcrumbActions>
                )}
                {title != null && <PageTitle>{title}</PageTitle>}
                {description != null && (
                  <PageDescription>{description}</PageDescription>
                )}
                {hasActions && (
                  <PageActions>
                    {secondaryActions?.map(
                      ({ key, label, ...action }, index) => (
                        <PageSecondaryAction key={key ?? index} {...action}>
                          {label}
                        </PageSecondaryAction>
                      ),
                    )}
                    {primaryAction && (
                      <PagePrimaryAction
                        {...primaryProps}
                        onClick={onPrimaryAction}
                      >
                        {primaryIcon}
                        {primaryLabel}
                      </PagePrimaryAction>
                    )}
                    {hasPagination && (
                      <PagePagination>
                        {paginationActions?.previous && (
                          <PagePreviousAction
                            {...previousProps}
                            onClick={onPrevious}
                          />
                        )}
                        {paginationActions?.next && (
                          <PageNextAction {...nextProps} onClick={onNext} />
                        )}
                      </PagePagination>
                    )}
                  </PageActions>
                )}
              </PageHeader>
            )}
            <PageContent>{children}</PageContent>
          </>
        ) : (
          children
        )}
      </div>
    </div>
  );
};

export type PageHeaderProps = ComponentProps<"header">;

export const PageHeader: FC<PageHeaderProps> = ({ className, ...props }) => {
  return (
    <header
      data-slot="page-header"
      className={cn(
        "max-md:bg-canvas max-md:group-data-overflow-y-start/layout-viewport:bg-sidebar grid grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-y-1 pb-4 max-md:sticky max-md:top-0 max-md:z-10 max-md:-mx-4 max-md:-mt-4 max-md:mb-4 max-md:h-16 max-md:shrink-0 max-md:py-3 max-md:pr-[calc(env(safe-area-inset-right)+1rem)] max-md:pl-[calc(env(safe-area-inset-left)+1rem)] max-md:group-data-overflow-y-start/layout-viewport:shadow-[inset_0_-1px_0_var(--border)]",
        className,
      )}
      {...props}
    />
  );
};

export type PageActionProps = Omit<
  ComponentProps<typeof Button>,
  "size" | "variant" | "className"
> & {
  className?: string;
};

export type PagePrimaryActionProps = PageActionProps;

export const PagePrimaryAction: FC<PagePrimaryActionProps> = ({
  className,
  nativeButton,
  render,
  ...props
}) => {
  return (
    <Button
      role={(nativeButton ?? render == null) ? undefined : "link"}
      {...props}
      className={cn("order-20", className)}
      data-slot="page-primary-action"
      nativeButton={nativeButton ?? render == null}
      render={render}
      variant="default"
    />
  );
};

export type PageSecondaryActionProps = Pick<
  PageActionProps,
  "className" | "disabled" | "title" | "loading" | "nativeButton" | "render"
> &
  AriaAttributes &
  DataAttributes & {
    children: ReactNode;
    destructive?: boolean;
    icon?: ReactNode;
    onAction?: () => void;
  };

export const PageSecondaryAction: FC<PageSecondaryActionProps> = () => {
  return null;
};

const isPageSecondaryActionElement = (
  child: ReactNode,
): child is ReactElement<
  PageSecondaryActionProps,
  typeof PageSecondaryAction
> => isValidElement(child) && child.type === PageSecondaryAction;

export { PageTitle, type PageTitleProps } from "./page-title.js";

export type PageDescriptionProps = ComponentProps<"p">;

export const PageDescription: FC<PageDescriptionProps> = ({
  className,
  ...props
}) => {
  return (
    <p
      data-slot="page-description"
      className={cn(
        "text-muted-foreground col-span-full row-start-2 min-w-0 text-sm wrap-anywhere max-md:hidden @2xl/page:col-start-2",
        className,
      )}
      {...props}
    />
  );
};

export type PageActionsProps = Omit<
  ComponentProps<"div">,
  "children" | "data-slot"
> & {
  children?: ReactNode;
  secondaryMenuLabel?: string;
};

function renderPrimaryMenuItem({
  key,
  props: { disabled, loading, nativeButton, render, children, ...action },
}: ReactElement<PagePrimaryActionProps>) {
  const native = nativeButton ?? render == null;
  const inactive = disabled || loading;
  return (
    <DropdownMenuItem
      key={key}
      disabled={inactive}
      nativeButton={native}
      render={
        <ButtonPrimitive
          {...action}
          disabled={inactive}
          nativeButton={native}
          render={render}
        />
      }
    >
      {children}
    </DropdownMenuItem>
  );
}

export const PageActions: FC<PageActionsProps> = ({
  children,
  className,
  secondaryMenuLabel,
  ...props
}) => {
  const { t } = useTranslation("thread-ui");
  const mobile = useIsMobile();
  const menuLabel = secondaryMenuLabel ?? t("page.moreActions", "More actions");
  const secondaryActions: Array<
    ReactElement<PageSecondaryActionProps, typeof PageSecondaryAction>
  > = [];
  const primaryActions: Array<ReactElement<PagePrimaryActionProps>> = [];
  const actionChildren: Array<ReactNode> = [];
  for (const child of Children.toArray(children)) {
    if (isPageSecondaryActionElement(child)) {
      secondaryActions.push(child);
    } else if (
      mobile &&
      isValidElement<PagePrimaryActionProps>(child) &&
      child.type === PagePrimaryAction
    ) {
      primaryActions.push(child);
    } else {
      actionChildren.push(child);
    }
  }
  const inlineSecondaryActions =
    secondaryActions.length > 3
      ? secondaryActions.slice(0, 2)
      : secondaryActions;
  const overflowSecondaryActions =
    secondaryActions.length > 3 ? secondaryActions.slice(2) : [];
  const renderSecondaryButtons = (actions: typeof secondaryActions) =>
    actions.map(
      (
        {
          key,
          props: {
            children,
            className,
            destructive,
            icon,
            nativeButton,
            render,
            onAction,
            ...props
          },
        },
        index,
      ) => (
        <Button
          key={key ?? index}
          {...props}
          className={className}
          data-slot="page-secondary-action"
          nativeButton={nativeButton ?? render == null}
          render={render}
          role={(nativeButton ?? render == null) ? undefined : "link"}
          variant={destructive ? "destructive" : "secondary"}
          onClick={() => onAction?.()}
        >
          {icon}
          {children}
        </Button>
      ),
    );
  const renderSecondaryMenuItems = (actions: typeof secondaryActions) =>
    actions.map(
      (
        {
          key,
          props: {
            children,
            className,
            destructive,
            disabled,
            icon,
            loading,
            nativeButton,
            render,
            onAction,
            ...props
          },
        },
        index,
      ) => (
        <DropdownMenuItem
          key={key ?? index}
          {...props}
          className={className}
          disabled={disabled || loading}
          nativeButton={nativeButton ?? false}
          render={render}
          variant={destructive ? "destructive" : "default"}
          onClick={() => onAction?.()}
        >
          {icon}
          {children}
        </DropdownMenuItem>
      ),
    );

  const renderMenu = (items: ReactNode) => (
    <DropdownMenu>
      <DropdownMenuTrigger
        render={
          <Button
            aria-label={menuLabel}
            className="max-md:size-10 max-md:rounded-full max-md:shadow-sm"
            size="icon"
            variant={mobile ? "outline" : "secondary"}
          >
            <MoreHorizontalIcon className="max-md:size-5" />
          </Button>
        }
      />
      <DropdownMenuContent align="end">{items}</DropdownMenuContent>
    </DropdownMenu>
  );

  return (
    <div
      {...props}
      data-slot="page-actions"
      className={cn(
        "col-start-3 row-start-1 ms-1 flex shrink-0 items-center gap-2 justify-self-end max-md:ms-3 [&>[data-slot=page-primary-action]]:order-20 [&>[data-slot=page-secondary-actions]]:order-10",
        className,
      )}
    >
      {secondaryActions.length > 0 || primaryActions.length > 0 ? (
        <div
          className="order-10 flex items-center gap-2"
          data-slot="page-secondary-actions"
        >
          {!mobile && (
            <div className="hidden @2xl/page:flex @2xl/page:items-center @2xl/page:gap-2">
              {renderSecondaryButtons(inlineSecondaryActions)}
            </div>
          )}
          <div
            key={mobile ? "mobile" : "desktop"}
            className={mobile ? undefined : "@2xl/page:hidden"}
          >
            {renderMenu(
              <>
                {primaryActions.map(renderPrimaryMenuItem)}
                {renderSecondaryMenuItems(secondaryActions)}
              </>,
            )}
          </div>
          {!mobile && overflowSecondaryActions.length > 0 ? (
            <div className="hidden @2xl/page:block">
              {renderMenu(renderSecondaryMenuItems(overflowSecondaryActions))}
            </div>
          ) : null}
        </div>
      ) : null}
      {actionChildren}
    </div>
  );
};

export type PageContentProps = ComponentProps<"div">;

export const PageContent: FC<PageContentProps> = ({ className, ...props }) => {
  return <div className={cn("flex-1", className)} {...props} />;
};

export { BreadcrumbActions, BreadcrumbAction } from "./breadcrumb-actions.js";
export type {
  BreadcrumbActionsProps,
  BreadcrumbActionProps,
} from "./breadcrumb-actions.js";

export {
  PagePagination,
  PagePreviousAction,
  PageNextAction,
} from "./pagination.js";
export type {
  PagePaginationProps,
  PagePaginationActionProps,
  PagePreviousActionProps,
  PageNextActionProps,
} from "./pagination.js";
