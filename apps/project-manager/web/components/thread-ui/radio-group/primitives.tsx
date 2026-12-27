"use client";

import { tv } from "tailwind-variants";
import { Radio as RadioPrimitive } from "@base-ui/react/radio";
import { RadioGroup as RadioGroupPrimitive } from "@base-ui/react/radio-group";
import { mergeClassName } from "@/components/thread-ui/common/index.js";

const radioGroupVariants = tv({ base: "grid w-full gap-3" });
const radioGroupItemVariants = tv({
  base: "group/radio-group-item peer relative flex aspect-square size-4 shrink-0 rounded-2xl border border-transparent bg-input/90 outline-none group-has-[:focus-visible]/field-label:border-transparent group-has-[:focus-visible]/field-label:ring-0 after:absolute after:-inset-x-3 after:-inset-y-2 focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/30 disabled:cursor-not-allowed disabled:opacity-50 aria-invalid:border-destructive aria-invalid:ring-3 aria-invalid:ring-destructive/20 dark:aria-invalid:border-destructive/50 dark:aria-invalid:ring-destructive/40 data-checked:bg-primary data-checked:text-primary-foreground dark:data-checked:bg-primary",
});
const radioGroupItemIndicatorVariants = tv({
  base: "flex size-4 items-center justify-center",
});
const radioGroupItemLabelVariants = tv({
  base: "absolute top-1/2 left-1/2 size-2 -translate-x-1/2 -translate-y-1/2 rounded-full bg-primary-foreground dark:size-2.5",
});

function RadioGroup({ className, ...props }: RadioGroupPrimitive.Props) {
  return (
    <RadioGroupPrimitive
      className={mergeClassName(radioGroupVariants(), className)}
      data-slot="radio-group"
      {...props}
    />
  );
}

function RadioGroupItem({ className, ...props }: RadioPrimitive.Root.Props) {
  return (
    <RadioPrimitive.Root
      className={mergeClassName(radioGroupItemVariants(), className)}
      data-slot="radio-group-item"
      {...props}
    >
      <RadioPrimitive.Indicator
        className={radioGroupItemIndicatorVariants()}
        data-slot="radio-group-indicator"
      >
        <span className={radioGroupItemLabelVariants()} />
      </RadioPrimitive.Indicator>
    </RadioPrimitive.Root>
  );
}

export { RadioGroup, RadioGroupItem };
