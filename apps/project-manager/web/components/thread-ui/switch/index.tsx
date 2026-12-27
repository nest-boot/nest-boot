"use client";

import { tv } from "tailwind-variants";
import { Switch as SwitchPrimitive } from "@base-ui/react/switch";
import { mergeClassName } from "@/components/thread-ui/common/index.js";

const switchVariants = tv({
  slots: {
    root: "peer group/switch relative inline-flex shrink-0 items-center rounded-2xl border-2 transition-all outline-none group-has-[:focus-visible]/field-label:ring-0 after:absolute after:-inset-x-3 after:-inset-y-2 focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/30 aria-invalid:border-destructive aria-invalid:ring-3 aria-invalid:ring-destructive/20 dark:aria-invalid:border-destructive/50 dark:aria-invalid:ring-destructive/40 data-checked:border-primary data-checked:bg-primary group-has-[:focus-visible]/field-label:data-checked:border-primary data-unchecked:border-transparent data-unchecked:bg-input/90 group-has-[:focus-visible]/field-label:data-unchecked:border-transparent data-disabled:cursor-not-allowed data-disabled:opacity-50",
    thumb:
      "pointer-events-none block rounded-2xl bg-background shadow-sm ring-0 transition-transform not-dark:bg-clip-padding data-checked:translate-x-[calc(100%-4px)] dark:data-checked:bg-primary-foreground data-unchecked:translate-x-0 dark:data-unchecked:bg-foreground",
  },
  variants: {
    size: {
      default: { root: "h-5 w-8", thumb: "size-4" },
      sm: { root: "h-4 w-6", thumb: "size-3" },
    },
  },
});

function Switch({
  className,
  size = "default",
  ...props
}: SwitchPrimitive.Root.Props & {
  size?: "sm" | "default";
}) {
  const { root, thumb } = switchVariants({ size });
  return (
    <SwitchPrimitive.Root
      className={mergeClassName(root(), className)}
      data-size={size}
      data-slot="switch"
      {...props}
    >
      <SwitchPrimitive.Thumb className={thumb()} data-slot="switch-thumb" />
    </SwitchPrimitive.Root>
  );
}

export { Switch };
