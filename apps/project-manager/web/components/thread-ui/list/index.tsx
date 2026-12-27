import { Select as SelectPrimitive } from "@base-ui/react/select";
import { ChevronRight, ChevronsUpDown } from "lucide-react";
import { useId } from "react";
import {
  SelectContent,
  SelectItem,
  SelectValue,
} from "@/components/ui/select.js";
import {
  Item,
  ItemActions,
  ItemContent,
  ItemDescription,
  ItemGroup,
  ItemMedia,
  ItemTitle,
} from "@/components/ui/item.js";
import { cn } from "@/lib/utils.js";
import type { SelectProps } from "@/components/thread-ui/select/index.js";
import type { ComponentProps, Key, ReactNode } from "react";

export type ListItemProps = {
  render?: ComponentProps<typeof Item>["render"];
  icon?: ReactNode;
  children: ReactNode;
  description?: ReactNode;
  actions?: ReactNode;
};

export type ListItemData = Omit<ListItemProps, "children"> & {
  id: Key;
  title: ReactNode;
};

export type ListProps = Omit<ComponentProps<typeof ItemGroup>, "children"> &
  (
    | { items: ReadonlyArray<ListItemData>; children?: never }
    | { items?: never; children: ReactNode }
  );

export function List({ items, children, className, ...props }: ListProps) {
  return (
    <ItemGroup {...props} className={cn("gap-0", className)}>
      {items
        ? items.map(({ id, title, ...item }) => (
            <ListItem key={id} {...item}>
              {title}
            </ListItem>
          ))
        : children}
    </ItemGroup>
  );
}

export function ListItem({
  render,
  icon,
  children,
  description,
  actions,
}: ListItemProps) {
  return (
    <div role="listitem" className="group/row not-last-of-type:border-b">
      <Item
        render={render}
        className="gap-3 rounded-none border-0 px-0 py-3 group-first/row:pt-1 group-last-of-type/row:pb-1"
      >
        <div className="flex min-w-24 flex-1 items-center gap-3">
          {icon && (
            <ItemMedia
              variant="icon"
              className="bg-muted/50 text-muted-foreground size-7 rounded-lg group-has-data-[slot=item-description]/item:translate-y-0 group-has-data-[slot=item-description]/item:self-center"
            >
              {icon}
            </ItemMedia>
          )}
          <ItemContent className="min-w-0">
            <ItemTitle className="block max-w-full truncate">
              {children}
            </ItemTitle>
            {description && (
              <ItemDescription className="text-xs leading-relaxed text-balance wrap-anywhere">
                {description}
              </ItemDescription>
            )}
          </ItemContent>
        </div>
        {actions && (
          <ItemActions className="ms-auto max-w-full min-w-0">
            {actions}
          </ItemActions>
        )}
      </Item>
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
        <span
          id={id}
          className="text-muted-foreground min-w-0 text-end text-sm wrap-anywhere"
        >
          {children}
        </span>
      )}
      <Icon
        aria-hidden="true"
        className="text-muted-foreground size-4 shrink-0 rtl:rotate-180"
      />
    </>
  );
}

export type ListSelectProps<Value extends string> = Pick<
  SelectProps<Value>,
  "items" | "value" | "onValueChange" | "disabled"
> & {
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
    <SelectPrimitive.Root<Value> items={items} {...props}>
      <ListItem
        render={
          <SelectPrimitive.Trigger
            nativeButton={false}
            render={<div />}
            aria-label={label}
            aria-describedby={description ? hintId : undefined}
            className="hover:bg-muted/50 cursor-pointer text-start outline-none select-none data-disabled:cursor-not-allowed data-disabled:opacity-50"
          />
        }
        icon={icon}
        description={description && <span id={hintId}>{description}</span>}
        actions={
          <ListItemValue icon={ChevronsUpDown}>
            <SelectValue />
          </ListItemValue>
        }
      >
        {label}
      </ListItem>
      <SelectContent align="end" className="w-max max-w-(--anchor-width)">
        {items.map(({ value, label }) => (
          <SelectItem key={value} value={value} className="min-h-10">
            {label}
          </SelectItem>
        ))}
      </SelectContent>
    </SelectPrimitive.Root>
  );
}
