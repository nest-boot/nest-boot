"use client";

import { tv } from "tailwind-variants";
import { mergeClassName } from "@/components/thread-ui/common/index.js";
import { DialogContent as DialogContentComponent } from "./primitives.js";
import type { VariantProps } from "tailwind-variants";
import type { ComponentProps, FC } from "react";

const placementVariants = tv({
  base: [
    "top-auto right-2 bottom-2 left-2 max-h-[80vh] w-auto max-w-full translate-0 overflow-y-auto",
    "md:top-1/2 md:right-auto md:bottom-auto md:left-1/2 md:w-[calc(100%-2rem)] md:-translate-1/2",
  ],
  variants: {
    size: {
      sm: "md:max-w-sm",
      md: "md:max-w-md",
      lg: "md:max-w-xl",
      xl: "md:max-w-3xl",
    },
  },
  defaultVariants: { size: "md" },
});

export const DialogContent: FC<
  ComponentProps<typeof DialogContentComponent> &
    VariantProps<typeof placementVariants>
> = ({ size, className, ...props }) => (
  <DialogContentComponent
    className={mergeClassName(placementVariants({ size }), className)}
    {...props}
  />
);

export {
  Dialog,
  DialogClose,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogOverlay,
  DialogPortal,
  DialogTitle,
  DialogTrigger,
} from "./primitives.js";
