export function workspaceToday(timezone: string, now = new Date()): string {
  const dateParts = new Intl.DateTimeFormat("en", {
    timeZone: timezone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(now);
  const { year, month, day } = Object.fromEntries(
    dateParts.map(({ type, value }) => [type, value]),
  );
  return `${year.padStart(4, "0")}-${month}-${day}`;
}

export function formatCalendarDate(value: string, locale: string | undefined) {
  const formatter = new Intl.DateTimeFormat(locale, {
    timeZone: "UTC",
    dateStyle: "medium",
  });
  return formatter.format(new Date(`${value}T00:00:00Z`));
}
