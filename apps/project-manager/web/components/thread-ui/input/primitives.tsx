"use client";

import { tv } from "tailwind-variants";
import { Input as InputPrimitive } from "@base-ui/react/input";
import { controlSurfaceVariants } from "@/components/thread-ui/common/index.js";
import type * as React from "react";

const inputVariants = tv({
  extend: controlSurfaceVariants,
  base: "h-8 w-full min-w-0 rounded-2xl px-2.5 py-1 text-base transition-[color,box-shadow] duration-200 outline-none file:inline-flex file:h-6 file:border-0 file:bg-transparent file:text-sm file:font-medium file:text-foreground placeholder:text-muted-foreground focus-visible:border-ring focus-visible:ring-2 focus-visible:ring-ring/7 dark:focus-visible:ring-ring/18 disabled:pointer-events-none disabled:cursor-not-allowed disabled:opacity-50 aria-invalid:border-destructive aria-invalid:ring-3 aria-invalid:ring-destructive/20 md:text-sm dark:aria-invalid:border-destructive/50 dark:aria-invalid:ring-destructive/40",
});

function Input({ className, type, ...props }: React.ComponentProps<"input">) {
  return (
    <InputPrimitive
      className={inputVariants({ className })}
      data-slot="input"
      type={type}
      {...props}
    />
  );
}

export { Input };
