"use client";

import { Select as BaseSelect } from "@base-ui/react/select";
import { tv } from "tailwind-variants";
import { Button } from "@/components/thread-ui/button/index.js";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectRoot,
} from "@/components/thread-ui/select/index.js";
import { PropertyChip } from "./property-bar.js";
import { PropertyRow, PropertyTrigger } from "./primitives.js";
import { PropertyCombobox } from "./property-combobox.js";
import type { PropertyOption, PropertySearch } from "./property-combobox.js";
import type { ReactNode } from "react";

const popup = tv({ base: "w-max max-w-[min(22rem,var(--available-width))]" });

export type PropertySelectProps = {
  label: string;
  items: Array<PropertyOption>;
  value: string;
  onValueChange: (value: string | null) => void;
  disabled?: boolean;
  action?: ReactNode;
  search?: PropertySearch;
  variant?: "inline" | "field" | "chip";
  icon?: ReactNode;
  emptyValue?: string;
  name?: string;
  className?: string;
};

export function PropertySelect({
  variant = "inline",
  action,
  icon,
  emptyValue,
  name,
  label,
  items,
  className,
  search,
  ...props
}: PropertySelectProps) {
  const footer =
    search?.error || search?.loadMore ? (
      <>
        {search.error && <p role="alert">{search.error}</p>}
        {search.loadMore && (
          <Button
            type="button"
            variant="ghost"
            disabled={props.disabled || search.loading}
            onClick={search.loadMore}
          >
            {search.loadMoreLabel}
          </Button>
        )}
      </>
    ) : null;
  if (variant === "field")
    return (
      <>
        <Select<string>
          name={name}
          className={className}
          label={label}
          items={items}
          {...props}
        />
        {footer}
      </>
    );
  const chip = variant === "chip";
  const trigger = (selected?: PropertyOption) =>
    chip ? (
      <PropertyChip icon={selected?.icon ?? icon} className={className} />
    ) : (
      <PropertyTrigger />
    );
  const placeholderValue =
    chip && props.value === emptyValue ? label : undefined;
  const selected = items.find((item) => item.value === props.value);
  const control = search ? (
    <PropertyCombobox
      {...props}
      search={search}
      label={label}
      items={items}
      footer={footer}
      trigger={trigger}
      placeholderValue={placeholderValue}
    />
  ) : (
    <SelectRoot<string> name={name} items={items} {...props}>
      <BaseSelect.Trigger
        aria-label={label}
        title={selected?.label}
        render={trigger(selected)}
      >
        {placeholderValue ?? <BaseSelect.Value placeholder={label} />}
      </BaseSelect.Trigger>
      <SelectContent align="end" className={popup()}>
        {items.map((item) => (
          <SelectItem key={item.value} value={item.value}>
            {item.icon}
            {item.label}
          </SelectItem>
        ))}
      </SelectContent>
    </SelectRoot>
  );
  return chip ? (
    <dl className="min-w-0">
      <dt className="sr-only">{label}</dt>
      <dd className="flex min-w-0 items-center gap-1">
        {control}
        {action}
      </dd>
    </dl>
  ) : (
    <PropertyRow label={label} action={action} className={className}>
      {control}
    </PropertyRow>
  );
}
