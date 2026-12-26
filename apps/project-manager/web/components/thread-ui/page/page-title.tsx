"use client";

import { useEffect, useRef, useState } from "react";

import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
import { cn } from "@/lib/utils";
import type { ComponentProps } from "react";

export type PageTitleProps = ComponentProps<"h2">;

export function PageTitle({ className, children, ...props }: PageTitleProps) {
  return (
    <h2
      data-slot="page-title"
      className={cn(
        "col-start-1 row-start-1 min-w-0 truncate py-0.5 text-lg font-semibold tracking-tight group-has-data-[slot=page-breadcrumb-actions]/page-header:col-start-2 @2xl/page:text-xl",
        className,
      )}
      {...props}
    >
      {typeof children === "string" ? (
        <TitleText>{children}</TitleText>
      ) : (
        children
      )}
    </h2>
  );
}

function TitleText({ children }: { children: string }) {
  const label = useRef<HTMLSpanElement>(null);
  const [clipped, setClipped] = useState(false);

  // The label moves into a button only when the available title space runs out.
  useEffect(() => {
    const element = label.current!;
    const observer = new ResizeObserver(() => {
      setClipped(element.scrollWidth > element.clientWidth);
    });
    observer.observe(element);
    return () => observer.disconnect();
  }, [children, clipped]);

  const text = (
    <span ref={label} className="block truncate">
      {children}
    </span>
  );
  if (!clipped) return text;

  return (
    <Popover>
      <PopoverTrigger
        openOnHover
        className="block w-full cursor-pointer text-start hover:underline focus-visible:outline-2 focus-visible:-outline-offset-2"
      >
        {text}
      </PopoverTrigger>
      <PopoverContent align="start" aria-label={children}>
        <p className="wrap-anywhere select-text">{children}</p>
      </PopoverContent>
    </Popover>
  );
}
