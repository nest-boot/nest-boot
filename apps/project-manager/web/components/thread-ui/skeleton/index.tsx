import { tv } from "tailwind-variants";

const skeletonVariants = tv({ base: "animate-pulse rounded-2xl bg-muted" });

function Skeleton({ className, ...props }: React.ComponentProps<"div">) {
  return (
    <div
      className={skeletonVariants({ className })}
      data-slot="skeleton"
      {...props}
    />
  );
}

export { Skeleton };
