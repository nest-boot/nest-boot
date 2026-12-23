import * as fc from "fast-check";

import { relativeDate } from "./relative-date.util.js";

it.each([
  ["s", "seconds"],
  ["m", "minutes"],
  ["h", "hours"],
  ["d", "days"],
  ["w", "weeks"],
  ["M", "months"],
  ["y", "years"],
])("binds %s and the caller's offset as PostgreSQL intervals", (unit, name) => {
  return fc.assert(
    fc.property(
      fc.integer({ min: -100, max: 100 }),
      fc.integer({ min: -840, max: 840 }),
      (amount, offset) => {
        const value = `${amount}${unit}`;
        const zone = `${-offset} minutes`;
        const interval = `${amount} ${name}`;
        const timestamp = relativeDate(value, "datetime", () => offset);
        expect(timestamp?.params).toEqual([zone, interval, zone]);
        expect(timestamp?.sql).toContain("now()");
        const date = relativeDate(value, "date", () => offset);
        if ("dwMy".includes(unit)) {
          expect(date?.params).toEqual([zone, interval]);
          expect(date?.sql).toMatch(/::date$/);
        } else {
          expect(date).toBeUndefined();
        }
      },
    ),
  );
});

it("leaves other values alone without reading the timezone", () => {
  const offset = vi.fn();
  for (const value of ["2028-02-29", "2028-02-29T00:00:00Z", "1d; select 1"]) {
    expect(relativeDate(value, "datetime", offset)).toBeUndefined();
  }
  expect(offset).not.toHaveBeenCalled();
});

it.each([
  ["s", 31536000],
  ["m", 525600],
  ["h", 8760],
  ["d", 365],
  ["w", 52],
  ["M", 12],
  ["y", 1],
] as const)(
  "guards %s offsets before constructing an overflowing interval",
  (unit, perYear) => {
    for (const [years, sign] of [
      [6000, -1],
      [290000, 1],
    ] as const) {
      const limit = Math.min(2147483647, years * perYear);
      expect(
        relativeDate(`${sign * limit}${unit}`, "datetime", () => 0),
      ).toBeDefined();
      if (limit < 2147483647) {
        expect(() =>
          relativeDate(`${sign * (limit + 1)}${unit}`, "datetime", () => 0),
        ).toThrow("Relative date");
      }
    }
  },
);
