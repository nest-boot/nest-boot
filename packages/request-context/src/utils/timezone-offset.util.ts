/**
 * @param timezone - Timezone selected by the context.
 * @param date - Instant for which to resolve daylight saving rules.
 * @returns UTC minus local time in minutes, following Date.getTimezoneOffset().
 * @throws {RangeError} If the timezone or date is invalid.
 */
export function timezoneOffset(timezone: string, date: Date): number {
  const formatter = new Intl.DateTimeFormat("en-US", {
    timeZone: timezone,
    timeZoneName: "longOffset",
  });
  const zone = formatter
    .formatToParts(date)
    .find((part) => part.type === "timeZoneName")?.value;
  if (zone === "GMT" || zone === "GMT+00:00") {
    return 0;
  }
  const match = /^GMT([+-])(\d{2}):(\d{2})(?::\d{2})?$/.exec(zone ?? "");
  if (!match) {
    throw new RangeError("Invalid timezone offset");
  }
  return (
    (match[1] === "+" ? -1 : 1) * (Number(match[2]) * 60 + Number(match[3]))
  );
}
