"use client";

import {
  createContext,
  useContext,
  useImperativeHandle,
  useLayoutEffect,
  useRef,
  useState,
} from "react";
import { ArrowDownIcon } from "lucide-react";
import { tv } from "tailwind-variants";
import { Button } from "@/components/thread-ui/button/index.js";
import { mergeClassName } from "@/components/thread-ui/common/index.js";
import type { ComponentProps, ReactNode, RefObject } from "react";

const styles = tv({
  slots: {
    root: "group/message-scroller relative flex size-full min-h-0 flex-col overflow-hidden",
    viewport:
      "scroll-fade-b size-full min-h-0 min-w-0 scrollbar-thin scrollbar-gutter-stable overflow-y-auto overscroll-contain contain-content [overflow-anchor:none]",
    content: "flex h-max min-h-full flex-col gap-8",
    item: "min-w-0 shrink-0  ",
    button:
      "border-border bg-background text-foreground hover:bg-muted hover:text-foreground absolute inset-s-1/2 -translate-x-1/2 transition-[translate,scale,opacity] duration-200 data-[active=false]:pointer-events-none data-[active=false]:scale-95 data-[active=false]:opacity-0 data-[active=false]:duration-400 data-[active=false]:ease-[cubic-bezier(0.7,0,0.84,0)] data-[active=true]:translate-y-0 data-[active=true]:scale-100 data-[active=true]:opacity-100 data-[active=true]:ease-[cubic-bezier(0.23,1,0.32,1)] data-[direction=end]:bottom-4 data-[direction=end]:data-[active=false]:translate-y-full data-[direction=start]:top-4 data-[direction=start]:data-[active=false]:-translate-y-full rtl:translate-x-1/2 data-[direction=start]:[&_svg]:rotate-180",
  },
})();

type Position = "start" | "end" | "last-anchor";
type Edges = { start: boolean; end: boolean };
type ScrollerContext = {
  viewport: RefObject<HTMLDivElement | null>;
  initial: Position;
  autoScroll: boolean;
  threshold: number;
  edges: Edges;
  setEdges: (edges: Edges) => void;
};
const Context = createContext<ScrollerContext | null>(null);

function useScroller() {
  const context = useContext(Context);
  if (!context)
    throw new Error("Wrap the conversation in MessageScrollerProvider.");
  return context;
}

export function MessageScrollerProvider({
  children,
  autoScroll = false,
  defaultScrollPosition = "end",
  scrollEdgeThreshold = 8,
}: {
  children: ReactNode;
  autoScroll?: boolean;
  defaultScrollPosition?: Position;
  scrollEdgeThreshold?: number;
}) {
  const viewport = useRef<HTMLDivElement>(null);
  const [edges, setEdges] = useState<Edges>({ start: false, end: false });
  const [initial] = useState(defaultScrollPosition);
  return (
    <Context.Provider
      value={{
        viewport,
        initial,
        autoScroll,
        threshold: Math.max(0, scrollEdgeThreshold),
        edges,
        setEdges,
      }}
    >
      {children}
    </Context.Provider>
  );
}

type DivProps = ComponentProps<"div">;

export function MessageScroller({ className, ...props }: DivProps) {
  return (
    <div
      className={styles.root({ className })}
      data-slot="message-scroller"
      {...props}
    />
  );
}

export function MessageScrollerViewport({
  className,
  ref,
  preserveScrollOnPrepend = true,
  ...props
}: DivProps & { preserveScrollOnPrepend?: boolean }) {
  const { viewport, initial, autoScroll, threshold, setEdges } = useScroller();
  useImperativeHandle(ref, () => viewport.current!, [viewport]);
  const initialized = useRef<Element | null>(null);
  useLayoutEffect(() => {
    const node = viewport.current;
    if (!node) return;
    let observed: Element | null | undefined;
    let first: Element | null = null;
    let following = false;
    let edges: Edges | undefined;
    const measure = () => {
      const remaining = node.scrollHeight - node.clientHeight - node.scrollTop;
      const start = node.scrollTop > threshold;
      const end = remaining > threshold;
      following = !end;
      if (edges?.start !== start || edges.end !== end) {
        edges = { start, end };
        setEdges(edges);
      }
    };
    const jump = (top: number) => node.scrollTo({ top, behavior: "instant" });
    const update = () => {
      const content = node.firstElementChild;
      // Observe direct children only. Token updates are handled by ResizeObserver.
      if (content !== observed) {
        if (observed) resize.unobserve(observed);
        mutations.disconnect();
        mutations.observe(node, { childList: true });
        if (content) {
          mutations.observe(content, { childList: true });
          resize.observe(content);
        }
        observed = content;
        first = null;
      }
      if (!content) {
        initialized.current = null;
        measure();
        return;
      }
      const next = content.firstElementChild;
      if (initialized.current !== content && next) {
        initialized.current = content;
        if (initial === "end") jump(node.scrollHeight);
        if (initial === "last-anchor") {
          const anchors = content.querySelectorAll("[data-scroll-anchor]");
          const anchor = anchors[anchors.length - 1];
          jump(
            anchor
              ? node.scrollTop +
                  anchor.getBoundingClientRect().top -
                  node.getBoundingClientRect().top
              : node.scrollHeight,
          );
        }
      } else if (
        first &&
        next !== first &&
        first.parentElement === content &&
        next &&
        preserveScrollOnPrepend
      ) {
        // Keep the same message under the reader when older history arrives.
        const insertedHeight =
          first.getBoundingClientRect().top - next.getBoundingClientRect().top;
        jump(node.scrollTop + insertedHeight);
      } else if (autoScroll && following) {
        jump(node.scrollHeight);
      }
      first = next;
      measure();
    };
    const resize = new ResizeObserver(update);
    resize.observe(node);
    const mutations = new MutationObserver(update);
    update();
    node.addEventListener("scroll", measure);
    return () => {
      node.removeEventListener("scroll", measure);
      resize.disconnect();
      mutations.disconnect();
    };
  }, [
    viewport,
    initial,
    autoScroll,
    threshold,
    setEdges,
    preserveScrollOnPrepend,
  ]);
  return (
    <div
      tabIndex={0}
      {...props}
      ref={viewport}
      className={styles.viewport({ className })}
      data-slot="message-scroller-viewport"
    />
  );
}

export function MessageScrollerContent({ className, ...props }: DivProps) {
  return (
    <div
      className={styles.content({ className })}
      data-slot="message-scroller-content"
      {...props}
    />
  );
}
export function MessageScrollerItem({
  messageId,
  scrollAnchor = false,
  className,
  ...props
}: DivProps & { messageId?: string; scrollAnchor?: boolean }) {
  return (
    <div
      className={styles.item({ className })}
      data-message-id={messageId}
      data-scroll-anchor={scrollAnchor ? "" : undefined}
      data-slot="message-scroller-item"
      {...props}
    />
  );
}

export function MessageScrollerButton({
  direction = "end",
  behavior = "auto",
  className,
  children,
  onClick,
  disabled,
  size = "icon-sm",
  variant = "secondary",
  ...props
}: ComponentProps<typeof Button> & {
  direction?: "start" | "end";
  behavior?: ScrollBehavior;
  "aria-label": string;
}) {
  const { viewport, edges } = useScroller();
  const active = edges[direction];
  return (
    <Button
      {...props}
      aria-hidden={!active}
      className={mergeClassName(styles.button(), className)}
      data-active={active ? "true" : "false"}
      data-direction={direction}
      data-slot="message-scroller-button"
      disabled={disabled || !active}
      size={size}
      variant={variant}
      onClick={(event) => {
        onClick?.(event);
        const node = viewport.current;
        if (!event.defaultPrevented && node)
          node.scrollTo({
            top: direction === "start" ? 0 : node.scrollHeight,
            behavior,
          });
      }}
    >
      {children ?? <ArrowDownIcon aria-hidden />}
    </Button>
  );
}
