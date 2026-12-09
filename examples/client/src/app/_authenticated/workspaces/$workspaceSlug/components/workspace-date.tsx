import { useTranslation } from "react-i18next";

import { formatCalendarDate } from "@/lib/workspace-date";

export function WorkspaceDate({
  value,
  overdue,
}: {
  value: string;
  overdue?: boolean;
}) {
  const { t, i18n } = useTranslation("common");
  return (
    <span className={overdue ? "text-destructive" : undefined}>
      <time dateTime={value}>
        {formatCalendarDate(value, i18n.resolvedLanguage)}
      </time>
      {overdue && <span className="ms-1">{t("dates.overdue")}</span>}
    </span>
  );
}
