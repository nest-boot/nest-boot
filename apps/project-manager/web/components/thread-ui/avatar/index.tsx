"use client";

import { tv } from "tailwind-variants";
import { Avatar as AvatarPrimitive } from "@base-ui/react/avatar";
import { mergeClassName } from "@/components/thread-ui/common/index.js";
import type * as React from "react";

const avatarVariants = tv({
  base: "group/avatar relative flex size-8 shrink-0 rounded-full select-none after:absolute after:inset-0 after:rounded-full after:border after:border-border after:mix-blend-darken data-[size=lg]:size-10 data-[size=sm]:size-6 dark:after:mix-blend-lighten",
});
const avatarImageVariants = tv({
  base: "aspect-square size-full rounded-full object-cover",
});
const avatarFallbackVariants = tv({
  base: "flex size-full items-center justify-center rounded-full bg-muted text-sm text-[color:color-mix(in_oklch,var(--muted-foreground),var(--foreground)_12%)] group-data-[size=sm]/avatar:text-xs",
});
const avatarBadgeVariants = tv({
  base: "absolute right-0 bottom-0 z-10 inline-flex items-center justify-center rounded-full bg-primary text-primary-foreground bg-blend-color ring-2 ring-background select-none group-data-[size=sm]/avatar:size-2 group-data-[size=sm]/avatar:[&>svg]:hidden group-data-[size=default]/avatar:size-2.5 group-data-[size=default]/avatar:[&>svg]:size-2 group-data-[size=lg]/avatar:size-3 group-data-[size=lg]/avatar:[&>svg]:size-2",
});
const avatarGroupVariants = tv({
  base: "group/avatar-group flex -space-x-2 *:data-[slot=avatar]:ring-2 *:data-[slot=avatar]:ring-background",
});
const avatarGroupCountVariants = tv({
  base: "relative flex size-8 shrink-0 items-center justify-center rounded-full bg-muted text-sm text-[color:color-mix(in_oklch,var(--muted-foreground),var(--foreground)_12%)] ring-2 ring-background group-has-data-[size=lg]/avatar-group:size-10 group-has-data-[size=sm]/avatar-group:size-6 [&>svg]:size-4 group-has-data-[size=lg]/avatar-group:[&>svg]:size-5 group-has-data-[size=sm]/avatar-group:[&>svg]:size-3",
});

function Avatar({
  className,
  size = "default",
  ...props
}: AvatarPrimitive.Root.Props & {
  size?: "default" | "sm" | "lg";
}) {
  return (
    <AvatarPrimitive.Root
      className={mergeClassName(avatarVariants(), className)}
      data-size={size}
      data-slot="avatar"
      {...props}
    />
  );
}

function AvatarImage({ className, ...props }: AvatarPrimitive.Image.Props) {
  return (
    <AvatarPrimitive.Image
      className={mergeClassName(avatarImageVariants(), className)}
      data-slot="avatar-image"
      {...props}
    />
  );
}

function AvatarFallback({
  className,
  ...props
}: AvatarPrimitive.Fallback.Props) {
  return (
    <AvatarPrimitive.Fallback
      className={mergeClassName(avatarFallbackVariants(), className)}
      data-slot="avatar-fallback"
      {...props}
    />
  );
}

function AvatarBadge({ className, ...props }: React.ComponentProps<"span">) {
  return (
    <span
      className={avatarBadgeVariants({ className })}
      data-slot="avatar-badge"
      {...props}
    />
  );
}

function AvatarGroup({ className, ...props }: React.ComponentProps<"div">) {
  return (
    <div
      className={avatarGroupVariants({ className })}
      data-slot="avatar-group"
      {...props}
    />
  );
}

function AvatarGroupCount({
  className,
  ...props
}: React.ComponentProps<"div">) {
  return (
    <div
      className={avatarGroupCountVariants({ className })}
      data-slot="avatar-group-count"
      {...props}
    />
  );
}

export {
  Avatar,
  AvatarImage,
  AvatarFallback,
  AvatarGroup,
  AvatarGroupCount,
  AvatarBadge,
};
