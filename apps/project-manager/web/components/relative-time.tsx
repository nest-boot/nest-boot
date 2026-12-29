import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";

const minute = 60_000;
const hour = 60 * minute;
const day = 24 * hour;

export function RelativeTime({
  value,
  timeZone,
  className,
}: {
  value: string;
  timeZone?: string;
  className?: string;
}) {
  const { t, i18n } = useTranslation("common");
  const locale = i18n.resolvedLanguage;
  const [now, setNow] = useState(Date.now);
  const timestamp = Date.parse(value);
  const elapsed = Math.max(0, now - timestamp);
  const recent = elapsed < 7 * day;
  const unit = elapsed < hour ? "minute" : elapsed < day ? "hour" : "day";
  const interval = unit === "minute" ? minute : unit === "hour" ? hour : day;
  const count = Math.floor(elapsed / interval);

  // Refresh at the next change of label, even for comments loaded mid-minute.
  const next = recent ? timestamp + (count + 1) * interval : now + hour;
  useEffect(() => {
    const timer = window.setTimeout(
      () => setNow(Date.now()),
      next - Date.now(),
    );
    return () => window.clearTimeout(timer);
  }, [next]);

  const title = new Intl.DateTimeFormat(locale, {
    dateStyle: "medium",
    timeStyle: "short",
    timeZone,
  }).format(timestamp);

  let label;
  if (elapsed < minute) {
    label = t("dates.just_now");
  } else if (recent) {
    label = new Intl.RelativeTimeFormat(locale).format(-count, unit);
  } else {
    const year = new Intl.DateTimeFormat(locale, { year: "numeric", timeZone });
    label = new Intl.DateTimeFormat(locale, {
      year: year.format(now) === year.format(timestamp) ? undefined : "numeric",
      month: "short",
      day: "numeric",
      timeZone,
    }).format(timestamp);
  }

  return (
    <time className={className} dateTime={value} title={title}>
      {label}
    </time>
  );
}
