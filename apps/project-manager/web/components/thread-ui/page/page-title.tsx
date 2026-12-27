"use client";

import { useEffect, useRef, useState } from "react";

import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover.js";
import { cn } from "@/lib/utils.js";
import type { ComponentProps } from "react";

export type PageTitleProps = ComponentProps<"h1">;

export function PageTitle({ className, children, ...props }: PageTitleProps) {
  return (
    <h1
      data-slot="page-title"
      className={cn(
        "col-start-2 row-start-1 min-w-0 truncate py-0.5 text-lg font-semibold tracking-tight max-md:text-sm max-md:font-medium md:@2xl/page:text-xl",
        className,
      )}
      {...props}
    >
      {typeof children === "string" ? (
        <TitleText>{children}</TitleText>
      ) : (
        children
      )}
    </h1>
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
