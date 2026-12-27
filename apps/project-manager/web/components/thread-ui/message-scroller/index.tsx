"use client";

import { MessageScroller as Primitive } from "@shadcn/react/message-scroller";
import { ArrowDownIcon } from "lucide-react";
import { tv } from "tailwind-variants";
import { Button } from "@/components/thread-ui/button/index.js";
import { mergeClassName } from "@/components/thread-ui/common/index.js";
import type { ComponentProps } from "react";

const styles = tv({
  slots: {
    root: "group/message-scroller relative flex size-full min-h-0 flex-col overflow-hidden",
    viewport:
      "scroll-fade-b size-full min-h-0 min-w-0 scrollbar-thin scrollbar-gutter-stable overflow-y-auto overscroll-contain contain-content data-pending-scroll:invisible [overflow-anchor:none]",
    content: "flex h-max min-h-full flex-col gap-8",
    item: "min-w-0 shrink-0",
    button:
      "border-border bg-background text-foreground hover:bg-muted hover:text-foreground absolute inset-s-1/2 -translate-x-1/2 transition-[translate,scale,opacity] duration-200 data-[active=false]:pointer-events-none data-[active=false]:scale-95 data-[active=false]:opacity-0 data-[active=false]:duration-400 data-[active=false]:ease-[cubic-bezier(0.7,0,0.84,0)] data-[active=true]:translate-y-0 data-[active=true]:scale-100 data-[active=true]:opacity-100 data-[active=true]:ease-[cubic-bezier(0.23,1,0.32,1)] data-[direction=end]:bottom-4 data-[direction=end]:data-[active=false]:translate-y-full data-[direction=start]:top-4 data-[direction=start]:data-[active=false]:-translate-y-full rtl:translate-x-1/2 data-[direction=start]:[&_svg]:rotate-180",
  },
})();

export function MessageScrollerProvider(
  props: ComponentProps<typeof Primitive.Provider>,
) {
  return <Primitive.Provider scrollPreviousItemPeek={0} {...props} />;
}

export function MessageScroller({
  className,
  ...props
}: ComponentProps<typeof Primitive.Root>) {
  return (
    <Primitive.Root
      {...props}
      className={styles.root({ className })}
      data-slot="message-scroller"
    />
  );
}

export function MessageScrollerViewport({
  className,
  ...props
}: ComponentProps<typeof Primitive.Viewport>) {
  return (
    <Primitive.Viewport
      {...props}
      className={styles.viewport({ className })}
      data-slot="message-scroller-viewport"
    />
  );
}

export function MessageScrollerContent({
  className,
  ...props
}: ComponentProps<typeof Primitive.Content>) {
  return (
    <Primitive.Content
      {...props}
      className={styles.content({ className })}
      data-slot="message-scroller-content"
    />
  );
}

export function MessageScrollerItem({
  className,
  ...props
}: ComponentProps<typeof Primitive.Item>) {
  return (
    <Primitive.Item
      {...props}
      className={styles.item({ className })}
      data-slot="message-scroller-item"
    />
  );
}

export function MessageScrollerButton({
  direction = "end",
  behavior = "auto",
  className,
  children,
  size = "icon-sm",
  variant = "secondary",
  ...props
}: Omit<ComponentProps<typeof Primitive.Button>, "render" | "className"> &
  Pick<ComponentProps<typeof Button>, "size" | "variant" | "className"> & {
    "aria-label": string;
  }) {
  return (
    <Primitive.Button
      {...props}
      behavior={behavior}
      data-direction={direction}
      data-slot="message-scroller-button"
      direction={direction}
      render={
        <Button
          className={mergeClassName(styles.button(), className)}
          size={size}
          variant={variant}
        />
      }
    >
      {children ?? <ArrowDownIcon aria-hidden />}
    </Primitive.Button>
  );
}
