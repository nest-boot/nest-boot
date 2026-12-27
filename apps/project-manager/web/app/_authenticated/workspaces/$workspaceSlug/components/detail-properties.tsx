import { useTranslation } from "react-i18next";
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
} from "@/components/thread-ui/card/index.js";
import {
  unsetPriority,
  usePriorityOptions,
} from "../hooks/use-priority-options.js";
import type { ReactNode } from "react";

export function DetailProperties({ children }: { children: ReactNode }) {
  const { t } = useTranslation("common");
  return (
    <Card>
      <CardHeader>
        <CardTitle>
          <h2>{t("detail.properties")}</h2>
        </CardTitle>
      </CardHeader>
      <CardContent>
        <dl className="[&_dt]:text-muted-foreground space-y-3 wrap-anywhere [&_dd]:col-span-3 [&_dt]:col-span-2 [&>div]:grid [&>div]:grid-cols-5 [&>div]:gap-2">
          {children}
        </dl>
      </CardContent>
    </Card>
  );
}

export function PriorityProperty({ value }: { value: number | null }) {
  const { label, options } = usePriorityOptions();
  const selected = options.find(
    (option) => option.value === String(value ?? unsetPriority),
  );
  return (
    <div>
      <dt>{label}</dt>
      <dd>{selected?.label}</dd>
    </div>
  );
}
