"use client";

import { tv } from "tailwind-variants";
import { Select } from "@base-ui/react/select";
import { useRender } from "@base-ui/react/use-render";
import { ChevronRight, ChevronsUpDown } from "lucide-react";
import { useId } from "react";
import {
  SelectContent,
  SelectItem,
  SelectRoot,
  SelectValue,
} from "@/components/thread-ui/select/index.js";
import type { ComponentProps, Key, ReactNode } from "react";

const listVariants = tv({ base: "flex w-full flex-col" });
const rowVariants = tv({ base: "group/row not-last-of-type:border-b" });
const itemVariants = tv({
  base: "flex w-full flex-wrap items-center gap-3 py-3 text-sm transition-colors outline-none group-first/row:pt-1 group-last-of-type/row:pb-1 focus-visible:ring-2 focus-visible:ring-ring [&:is(a,button)]:hover:bg-muted/50",
});
const bodyVariants = tv({ base: "flex min-w-24 flex-1 items-center gap-3" });
const mediaVariants = tv({
  base: "bg-muted/50 text-muted-foreground flex size-7 shrink-0 items-center justify-center rounded-lg [&_svg]:size-4",
});
const contentVariants = tv({ base: "flex min-w-0 flex-1 flex-col gap-1" });
const titleVariants = tv({ base: "truncate text-sm leading-snug font-medium" });
const secondaryText =
  "text-[color:color-mix(in_oklch,var(--muted-foreground),var(--foreground)_10%)]";
const descriptionVariants = tv({
  base: [
    secondaryText,
    "line-clamp-2 text-xs leading-relaxed text-balance wrap-anywhere",
  ],
});
const actionsVariants = tv({
  base: "ms-auto flex max-w-full min-w-0 items-center gap-2",
});
const valueVariants = tv({
  base: [secondaryText, "min-w-0 text-end text-sm wrap-anywhere"],
});
const arrowVariants = tv({
  base: "text-muted-foreground size-4 shrink-0 rtl:rotate-180",
});

export type ListItemProps = {
  render?: useRender.ComponentProps<"div">["render"];
  icon?: ReactNode;
  children: ReactNode;
  description?: ReactNode;
  actions?: ReactNode;
};

export type ListItemData = Omit<ListItemProps, "children"> & {
  id: Key;
  title: ReactNode;
};

export type ListProps = Omit<ComponentProps<"div">, "children"> &
  (
    | { items: ReadonlyArray<ListItemData>; children?: never }
    | { items?: never; children: ReactNode }
  );

export function List({ items, children, className, ...props }: ListProps) {
  return (
    <div
      data-slot="item-group"
      role="list"
      {...props}
      className={listVariants({ className })}
    >
      {items
        ? items.map(({ id, title, ...item }) => (
            <ListItem key={id} {...item}>
              {title}
            </ListItem>
          ))
        : children}
    </div>
  );
}

export function ListItem({
  render,
  icon,
  children,
  description,
  actions,
}: ListItemProps) {
  const item = useRender({
    defaultTagName: "div",
    render,
    props: {
      "data-slot": "item",
      className: itemVariants(),
      children: (
        <>
          <div className={bodyVariants()}>
            {icon && (
              <div className={mediaVariants()} data-slot="item-media">
                {icon}
              </div>
            )}
            <div className={contentVariants()} data-slot="item-content">
              <div className={titleVariants()} data-slot="item-title">
                {children}
              </div>
              {description && (
                <p
                  className={descriptionVariants()}
                  data-slot="item-description"
                >
                  {description}
                </p>
              )}
            </div>
          </div>
          {actions && (
            <div className={actionsVariants()} data-slot="item-actions">
              {actions}
            </div>
          )}
        </>
      ),
    },
  });
  return (
    <div className={rowVariants()} role="listitem">
      {item}
    </div>
  );
}

export function ListItemValue({
  children,
  id,
  icon: Icon = ChevronRight,
}: {
  icon?: typeof ChevronRight;
  children?: ReactNode;
  id?: string;
}) {
  return (
    <>
      {children != null && (
        <span className={valueVariants()} id={id}>
          {children}
        </span>
      )}
      <Icon aria-hidden="true" className={arrowVariants()} />
    </>
  );
}

const triggerVariants = tv({
  base: "hover:bg-muted/50 cursor-pointer text-start select-none data-disabled:cursor-not-allowed data-disabled:opacity-50",
});
const popupVariants = tv({ base: "w-max max-w-(--anchor-width)" });
const optionVariants = tv({ base: "min-h-10" });

export type ListSelectProps<Value extends string> = Pick<
  Select.Root.Props<Value>,
  "value" | "onValueChange" | "disabled"
> & {
  items: Array<{ value: string; label: ReactNode }>;
  icon?: ReactNode;
  label: string;
  description?: ReactNode;
};

export function ListSelect<Value extends string>({
  icon,
  label,
  description,
  items,
  ...props
}: ListSelectProps<Value>) {
  const hintId = useId();
  return (
    <SelectRoot<Value> items={items} {...props}>
      <ListItem
        description={description && <span id={hintId}>{description}</span>}
        icon={icon}
        actions={
          <ListItemValue icon={ChevronsUpDown}>
            <SelectValue />
          </ListItemValue>
        }
        render={
          <Select.Trigger
            aria-describedby={description ? hintId : undefined}
            aria-label={label}
            className={triggerVariants()}
            nativeButton={false}
            render={<div />}
          />
        }
      >
        {label}
      </ListItem>
      <SelectContent align="end" className={popupVariants()}>
        {items.map(({ value, label }) => (
          <SelectItem key={value} className={optionVariants()} value={value}>
            {label}
          </SelectItem>
        ))}
      </SelectContent>
    </SelectRoot>
  );
}
