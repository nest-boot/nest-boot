import { tv } from "tailwind-variants";
import type { VariantProps } from "tailwind-variants";

const emptyVariants = tv({
  base: "flex w-full min-w-0 flex-1 flex-col items-center justify-center gap-4 rounded-3xl border-dashed p-12 text-center text-balance",
});
const emptyHeaderVariants = tv({
  base: "flex max-w-sm flex-col items-center gap-2",
});
const emptyTitleVariants = tv({
  base: "font-heading text-lg font-medium tracking-tight",
});
const emptyDescriptionVariants = tv({
  base: "text-sm/relaxed text-muted-foreground [&>a]:underline [&>a]:underline-offset-4 [&>a:hover]:text-primary",
});
const emptyContentVariants = tv({
  base: "flex w-full max-w-sm min-w-0 flex-col items-center gap-4 text-sm text-balance",
});

function Empty({ className, ...props }: React.ComponentProps<"div">) {
  return (
    <div
      className={emptyVariants({ className })}
      data-slot="empty"
      {...props}
    />
  );
}

function EmptyHeader({ className, ...props }: React.ComponentProps<"div">) {
  return (
    <div
      className={emptyHeaderVariants({ className })}
      data-slot="empty-header"
      {...props}
    />
  );
}

const emptyMediaVariants = tv({
  base: "mb-2 flex shrink-0 items-center justify-center [&_svg]:pointer-events-none [&_svg]:shrink-0",
  variants: {
    variant: {
      default: "bg-transparent",
      icon: "flex size-10 shrink-0 items-center justify-center rounded-xl bg-muted text-foreground [&_svg:not([class*='size-'])]:size-5",
    },
  },
  defaultVariants: {
    variant: "default",
  },
});

function EmptyMedia({
  className,
  variant = "default",
  ...props
}: React.ComponentProps<"div"> & VariantProps<typeof emptyMediaVariants>) {
  return (
    <div
      className={emptyMediaVariants({ variant, className })}
      data-slot="empty-icon"
      data-variant={variant}
      {...props}
    />
  );
}

function EmptyTitle({ className, ...props }: React.ComponentProps<"div">) {
  return (
    <div
      className={emptyTitleVariants({ className })}
      data-slot="empty-title"
      {...props}
    />
  );
}

function EmptyDescription({ className, ...props }: React.ComponentProps<"p">) {
  return (
    <div
      className={emptyDescriptionVariants({ className })}
      data-slot="empty-description"
      {...props}
    />
  );
}

function EmptyContent({ className, ...props }: React.ComponentProps<"div">) {
  return (
    <div
      className={emptyContentVariants({ className })}
      data-slot="empty-content"
      {...props}
    />
  );
}

export {
  Empty,
  EmptyHeader,
  EmptyTitle,
  EmptyDescription,
  EmptyContent,
  EmptyMedia,
};
