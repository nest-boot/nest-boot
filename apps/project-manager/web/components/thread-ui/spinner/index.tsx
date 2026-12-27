"use client";

import { tv } from "tailwind-variants";
import { useTranslation } from "react-i18next";
import { Loader2Icon } from "lucide-react";

const spinnerVariants = tv({ base: "size-4 animate-spin" });

function Spinner({ className, ...props }: React.ComponentProps<"svg">) {
  const { t } = useTranslation("thread-ui");
  return (
    <Loader2Icon
      aria-label={t("primitives.loading", "Loading")}
      className={spinnerVariants({ className })}
      data-slot="spinner"
      role="status"
      {...props}
    />
  );
}

export { Spinner };
