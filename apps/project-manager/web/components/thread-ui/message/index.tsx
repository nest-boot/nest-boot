import { tv } from "tailwind-variants";
import type { ComponentProps } from "react";

const styles = tv({
  slots: {
    group: "flex min-w-0 flex-col gap-2",
    root: "group/message relative flex w-full min-w-0 gap-2 text-sm data-[align=end]:flex-row-reverse",
    avatar:
      "bg-muted flex w-fit min-w-8 shrink-0 items-center justify-center self-end overflow-hidden rounded-full group-has-data-[slot=message-footer]/message:-translate-y-8",
    content:
      "flex w-full min-w-0 flex-col gap-2.5 wrap-break-word group-data-[align=end]/message:*:data-slot:self-end",
    header:
      "text-muted-foreground flex max-w-full min-w-0 items-center px-3 text-xs font-medium group-has-data-[variant=ghost]/message:px-0",
    footer:
      "text-muted-foreground flex max-w-full min-w-0 items-center px-3 text-xs font-medium group-has-data-[variant=ghost]/message:px-0 group-data-[align=end]/message:justify-end",
  },
})();
function MessageGroup({ className, ...props }: ComponentProps<"div">) {
  return (
    <div
      className={styles.group({ className })}
      data-slot="message-group"
      {...props}
    />
  );
}

function Message({
  className,
  align = "start",
  ...props
}: ComponentProps<"div"> & { align?: "start" | "end" }) {
  return (
    <div
      className={styles.root({ className })}
      data-align={align}
      data-slot="message"
      {...props}
    />
  );
}

function MessageAvatar({ className, ...props }: ComponentProps<"div">) {
  return (
    <div
      className={styles.avatar({ className })}
      data-slot="message-avatar"
      {...props}
    />
  );
}

function MessageContent({ className, ...props }: ComponentProps<"div">) {
  return (
    <div
      className={styles.content({ className })}
      data-slot="message-content"
      {...props}
    />
  );
}

function MessageHeader({ className, ...props }: ComponentProps<"div">) {
  return (
    <div
      className={styles.header({ className })}
      data-slot="message-header"
      {...props}
    />
  );
}

function MessageFooter({ className, ...props }: ComponentProps<"div">) {
  return (
    <div
      className={styles.footer({ className })}
      data-slot="message-footer"
      {...props}
    />
  );
}

export {
  MessageGroup,
  Message,
  MessageAvatar,
  MessageContent,
  MessageFooter,
  MessageHeader,
};
