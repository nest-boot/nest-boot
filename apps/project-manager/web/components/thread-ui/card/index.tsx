import { tv } from "tailwind-variants";
import type { VariantProps } from "tailwind-variants";
import type { ComponentProps } from "react";

const cardVariants = tv({
  slots: {
    root: "group/card bg-card text-card-foreground ring-foreground/5 dark:ring-foreground/10 flex flex-col gap-(--card-spacing) overflow-hidden rounded-[min(var(--radius-4xl),24px)] py-(--card-spacing) text-sm shadow-sm ring-1 [--card-spacing:--spacing(3)] has-[>img:first-child]:pt-0 md:[--card-spacing:--spacing(4)] *:[img:first-child]:rounded-t-[min(var(--radius-4xl),24px)] *:[img:last-child]:rounded-b-[min(var(--radius-4xl),24px)]",
    header:
      "group/card-header @container/card-header grid grid-cols-1 items-center gap-1.5 rounded-t-[min(var(--radius-4xl),24px)] px-(--card-spacing) has-data-[slot=card-action]:grid-cols-[minmax(0,1fr)_auto] [.border-b]:pb-(--card-spacing)",
    title: "text-base font-medium wrap-anywhere",
    description: "col-span-full text-muted-foreground text-sm wrap-anywhere",
    action: "col-start-2 row-start-1 flex items-center justify-self-end",
    content: "px-(--card-spacing)",
    footer:
      "flex items-center rounded-b-[min(var(--radius-4xl),24px)] px-(--card-spacing) [.border-t]:pt-(--card-spacing)",
  },
  variants: {
    flush: { true: { root: "gap-0 py-0" } },
  },
});

const cardStyles = cardVariants();

export type CardProps = ComponentProps<"div"> &
  VariantProps<typeof cardVariants>;

export function Card({ className, flush, ...props }: CardProps) {
  const { root } = cardVariants({ flush });
  return <div className={root({ className })} data-slot="card" {...props} />;
}

export function CardHeader({ className, ...props }: ComponentProps<"div">) {
  return (
    <div
      className={cardStyles.header({ className })}
      data-slot="card-header"
      {...props}
    />
  );
}

export function CardTitle({ className, ...props }: ComponentProps<"div">) {
  return (
    <div
      className={cardStyles.title({ className })}
      data-slot="card-title"
      {...props}
    />
  );
}

export function CardDescription({
  className,
  ...props
}: ComponentProps<"div">) {
  return (
    <div
      className={cardStyles.description({ className })}
      data-slot="card-description"
      {...props}
    />
  );
}

export function CardAction({ className, ...props }: ComponentProps<"div">) {
  return (
    <div
      className={cardStyles.action({ className })}
      data-slot="card-action"
      {...props}
    />
  );
}

export function CardContent({ className, ...props }: ComponentProps<"div">) {
  return (
    <div
      className={cardStyles.content({ className })}
      data-slot="card-content"
      {...props}
    />
  );
}

export function CardFooter({ className, ...props }: ComponentProps<"div">) {
  return (
    <div
      className={cardStyles.footer({ className })}
      data-slot="card-footer"
      {...props}
    />
  );
}
