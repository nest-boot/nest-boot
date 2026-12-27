"use client";

import { tv } from "tailwind-variants";
import { Separator as SeparatorPrimitive } from "@base-ui/react/separator";
import { mergeClassName } from "@/components/thread-ui/common/index.js";

const separatorVariants = tv({
  base: "shrink-0 bg-border",
  variants: {
    orientation: { horizontal: "h-px w-full", vertical: "w-px self-stretch" },
  },
  defaultVariants: { orientation: "horizontal" },
});

function Separator({
  className,
  orientation = "horizontal",
  ...props
}: SeparatorPrimitive.Props) {
  return (
    <SeparatorPrimitive
      className={mergeClassName(separatorVariants({ orientation }), className)}
      data-slot="separator"
      orientation={orientation}
      {...props}
    />
  );
}

export { Separator };
