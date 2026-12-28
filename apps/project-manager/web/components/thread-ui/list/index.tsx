"use client";

import { tv } from "tailwind-variants";
import { Select } from "@base-ui/react/select";
import { useRender } from "@base-ui/react/use-render";
import { ChevronRight, ChevronsUpDown } from "lucide-react";
import { useId, useState } from "react";
import { Card } from "@/components/thread-ui/card/index.js";
import {
  SelectContent,
  SelectItem,
  SelectRoot,
  SelectValue,
} from "@/components/thread-ui/select/index.js";
import type { VariantProps } from "tailwind-variants";
import type { ComponentProps, Key, PointerEvent, ReactNode } from "react";

const listVariants = tv({
  base: "flex w-full flex-col",
  variants: {
    variant: {
      card: "gap-0 py-0 [--list-inset:--spacing(4)]",
      plain: "[--list-inset:--spacing(2)] md:[--list-inset:--spacing(3)]",
    },
  },
});
const rowVariants = tv({
  base: "group/row relative after:pointer-events-none after:absolute after:inset-x-(--list-inset) after:bottom-0 after:border-border not-last-of-type:after:border-b",
});
const itemVariants = tv({
  base: [
    "flex w-full flex-wrap items-center gap-3 px-(--list-inset) py-3 text-sm transition-colors outline-none group-first/row:rounded-t-[1rem] group-last-of-type/row:rounded-b-[1rem] focus-visible:inset-ring-2 focus-visible:inset-ring-ring",
    "[&:is(a,button)]:hover:bg-muted/50 [&:is(a,button)]:active:bg-foreground/10 [&:is(a,button)]:active:transition-none",
    "data-touch-pressed:bg-foreground/10 data-touch-pressed:transition-none",
  ],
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
  base: [secondaryText, "truncate text-xs leading-relaxed"],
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
  VariantProps<typeof listVariants> &
  (
    | { items: ReadonlyArray<ListItemData>; children?: never }
    | { items?: never; children: ReactNode }
  );

export function List({
  items,
  children,
  className,
  variant = "card",
  ...props
}: ListProps) {
  const Root = variant === "plain" ? "div" : Card;
  return (
    <Root
      data-slot={variant === "plain" ? "item-group" : "card"}
      role="list"
      {...props}
      className={listVariants({ variant, className })}
    >
      {items
        ? items.map(({ id, title, ...item }) => (
            <ListItem key={id} {...item}>
              {title}
            </ListItem>
          ))
        : children}
    </Root>
  );
}

export function ListItem({
  render,
  icon,
  children,
  description,
  actions,
}: ListItemProps) {
  const [touchPressed, setTouchPressed] = useState(false);
  const endPress = () => setTouchPressed(false);
  const item = useRender({
    defaultTagName: "div",
    render,
    props: {
      "data-slot": "item",
      "data-touch-pressed": touchPressed || undefined,
      onPointerDown(event: PointerEvent<HTMLElement>) {
        if (
          event.pointerType === "touch" &&
          event.isPrimary &&
          event.currentTarget.matches(
            "a[href],button:enabled,[role=combobox]:not([data-disabled])",
          )
        ) {
          setTouchPressed(true);
        }
      },
      onPointerUp: endPress,
      onPointerCancel: endPress,
      onLostPointerCapture: endPress,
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
  base: "hover:bg-muted/50 active:bg-foreground/10 active:transition-none cursor-pointer text-start select-none data-disabled:cursor-not-allowed data-disabled:opacity-50",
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
