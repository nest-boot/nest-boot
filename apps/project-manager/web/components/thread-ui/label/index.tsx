"use client";

import { cva } from "class-variance-authority";
import { cn } from "@/lib/utils.js";
import type { ComponentProps } from "react";

const labelVariants = cva(
  "flex items-center gap-2 text-sm leading-none font-medium select-none group-data-[disabled=true]:pointer-events-none group-data-[disabled=true]:opacity-50 peer-disabled:cursor-not-allowed peer-disabled:opacity-50",
);

function Label({ className, ...props }: ComponentProps<"label">) {
  return (
    <label
      className={cn(labelVariants(), className)}
      data-slot="label"
      {...props}
    />
  );
}

export { Label };
