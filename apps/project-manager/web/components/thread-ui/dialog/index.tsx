"use client";

import { tv } from "tailwind-variants";
import { mergeClassName } from "@/components/thread-ui/common/index.js";
import { DialogContent as DialogContentComponent } from "./primitives.js";
import type { ComponentProps, FC } from "react";

const placementVariants = tv({
  base: [
    "top-auto right-2 bottom-2 left-2 max-h-[80vh] w-auto max-w-full translate-0 overflow-y-auto",
    "sm:top-1/2 sm:right-auto sm:bottom-auto sm:left-1/2 sm:w-full sm:-translate-1/2",
  ],
});

export const DialogContent: FC<
  ComponentProps<typeof DialogContentComponent>
> = ({ className, ...props }) => (
  <DialogContentComponent
    className={mergeClassName("", className, placementVariants())}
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
