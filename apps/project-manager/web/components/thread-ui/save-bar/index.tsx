import { Check, X } from "lucide-react";
import { twMerge } from "tailwind-variants";
import { Button } from "@/components/thread-ui/button/index.js";
import { LayoutTopOverlay } from "@/components/thread-ui/layout/index.js";

const actionClassName = "size-10 rounded-full p-0 md:h-8 md:w-auto md:px-3";

export interface SaveBarProps {
  form: string;
  pending: boolean;
  onDiscard: () => void;
  label: string;
  discardLabel: string;
  saveLabel: string;
  destructive?: boolean;
}

export function SaveBar({
  form,
  pending,
  onDiscard,
  label,
  discardLabel,
  saveLabel,
  destructive,
}: SaveBarProps) {
  return (
    <LayoutTopOverlay>
      <section
        aria-label={label}
        data-slot="save-bar"
        className="md:bg-foreground md:text-background pointer-events-auto flex w-full items-center justify-between gap-1 md:mt-2 md:w-fit md:rounded-full md:p-1 md:ps-4 md:shadow-lg"
      >
        <span
          role="status"
          className="sr-only text-sm font-medium md:not-sr-only md:me-3 md:truncate"
        >
          {label}
        </span>
        <Button
          type="button"
          variant="outline"
          aria-label={discardLabel}
          className={twMerge(
            actionClassName,
            "md:bg-background/15 md:hover:bg-background/25 md:border-transparent",
          )}
          disabled={pending}
          onClick={onDiscard}
        >
          <X aria-hidden className="size-5 md:hidden" />
          <span className="hidden md:inline">{discardLabel}</span>
        </Button>
        <Button
          form={form}
          type="submit"
          aria-label={saveLabel}
          loading={pending}
          className={twMerge(
            actionClassName,
            "max-md:bg-clip-border",
            destructive
              ? "bg-destructive hover:bg-destructive/90 text-white"
              : "bg-foreground text-background hover:bg-foreground/90 md:bg-background md:text-foreground md:hover:bg-background/90",
          )}
        >
          <Check aria-hidden className="size-5 md:hidden" />
          <span className="hidden md:inline">{saveLabel}</span>
        </Button>
      </section>
    </LayoutTopOverlay>
  );
}
