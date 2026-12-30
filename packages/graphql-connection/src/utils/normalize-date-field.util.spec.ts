import { isRaw } from "@mikro-orm/core";
import { REQUEST, RequestContext } from "@nest-boot/request-context";
import * as fc from "fast-check";

import type { ConnectionFieldOptions } from "../interfaces/index.js";
import { createFilter } from "./create-filter.util.js";
import { normalizeDateField } from "./normalize-date-field.util.js";
import { parseConnectionQuery } from "./parse-connection-query.util.js";

interface Event {
  startsAt: Date;
  due: string;
}

const fieldOptionsMap = new Map<string, ConnectionFieldOptions<Event>>([
  [
    "when",
    {
      field: "when",
      type: "datetime",
      replacement: ({ operator, value }) => ({
        startsAt: { [operator]: value },
      }),
    },
  ],
  ["due", { field: "due", type: "date" }],
]);
const { filterQuerySchema } = createFilter("Events", fieldOptionsMap);
const search = (query: string) =>
  parseConnectionQuery(query, { fieldOptionsMap, filterQuerySchema });
const filter = (when: unknown) => filterQuerySchema.parse({ when });

it("normalizes timestamp callback operands without a registered target path", async () => {
  await fc.assert(
    fc.property(fc.integer({ min: -840, max: 840 }), async (offset) => {
      await RequestContext.run(
        () => {
          RequestContext.set(REQUEST, {
            headers: { "x-timezone-offset": String(offset) },
          });
          const start = Date.UTC(2028, 1, 1) + offset * 60000;
          const range = (days: number) => ({
            $and: [
              { startsAt: { $gte: new Date(start).toISOString() } },
              {
                startsAt: {
                  $lt: new Date(start + days * 86400000).toISOString(),
                },
              },
            ],
          });
          expect(search("when:2028-02")).toEqual(range(29));
          expect(filter({ $between: ["2028-02-01", "2028-02-29"] })).toEqual(
            range(29),
          );
          expect(filter("2028-02-01")).toEqual(range(1));
          expect(filter({ $ne: "2028-02-01" })).toEqual({ $not: range(1) });
          expect(filter({ $nin: ["2028-02-01", null] })).toEqual({
            $not: { $or: [range(1), { startsAt: { $eq: null } }] },
          });
          const instant = search('when:"2028-02-01T00:00:00"')?.startsAt as {
            $eq: string;
          };
          expect(Date.parse(instant.$eq)).toBe(start);
        },
        { type: "http" },
      );
    }),
  );
});

it("passes SQL intervals to callbacks without resolving the database clock", () => {
  const value = search("when:>=-7d")?.startsAt as { $gte: unknown };
  expect(isRaw(value.$gte)).toBe(true);
  expect(filter({ $gte: "-7d" })).toStrictEqual({ startsAt: value });
});

it.each(["$in", "$nin"] as const)(
  "keeps null members alongside relative timestamps in %s callbacks",
  (operator) => {
    const instant = "2028-01-01T00:00:00Z";
    expect(filter({ [operator]: ["-1d", null, instant] })).toEqual({
      startsAt: {
        [operator]: [
          expect.objectContaining({ sql: expect.stringContaining("now()") }),
          null,
          instant,
        ],
      },
    });
  },
);

it.each([
  [">=", "2147483647y"],
  [">=", "-10000y"],
  [">=", "1000000000w"],
  ["", "0000-02-29"],
  ["", "9999-12-31"],
  ["", "2026-01-01T00:00:00+23:00"],
])("rejects %s%s before SQL execution", async (op, value) => {
  await RequestContext.run(
    () => {
      RequestContext.setTimezone("UTC");
      const error = expect.objectContaining({
        extensions: { code: "BAD_USER_INPUT" },
      });
      expect(() => search(`when:${op}"${value}"`)).toThrow(error);
      expect(() => filter(op ? { $gte: value } : value)).toThrow(error);
    },
    { type: "test" },
  );
});

it("checks ordinary dates and relative calendar ranges too", () => {
  expect(() => search("due:0000-02-29")).toThrow();
  expect(() => search("due:>=2147483647y")).toThrow();
});

it("resolves calendar callback lists without expanding days", () => {
  const { filterQuerySchema } = createFilter<Event>(
    "CalendarEvents",
    new Map([
      [
        "deadline",
        {
          field: "deadline",
          type: "date",
          replacement: ({ operator, value }) => ({
            due: { [operator]: value },
          }),
        },
      ],
    ]),
  );
  const due = filterQuerySchema.parse({
    deadline: { $in: ["2028-02-29", "-1d", null] },
  }).due as { $in: unknown[] };
  expect(due.$in[0]).toBe("2028-02-29");
  expect(isRaw(due.$in[1])).toBe(true);
  expect(due.$in[2]).toBeNull();
});

it("checks UTC rollover and preserves the supported year endpoints", async () => {
  await RequestContext.run(
    () => {
      RequestContext.setTimezone("UTC");
      expect(filter("0001-01-01")).toHaveProperty(
        "$and.0.startsAt.$gte",
        "0001-01-01T00:00:00.000Z",
      );
      expect(filter("9999-12-30")).toHaveProperty(
        "$and.1.startsAt.$lt",
        "9999-12-31T00:00:00.000Z",
      );
    },
    { type: "test" },
  );
  await RequestContext.run(
    () => {
      RequestContext.set(REQUEST, { headers: { "x-timezone-offset": "-60" } });
      expect(() => filter("0001-01-01")).toThrow("Calendar boundary");
      expect(filter({ $gt: "0001-01-01" })).toEqual({
        startsAt: { $gte: "0001-01-01T23:00:00.000Z" },
      });
    },
    { type: "http" },
  );
});

it("checks explicit displacements separately from the caller offset", async () => {
  await fc.assert(
    fc.property(fc.integer({ min: 0, max: 23 }), fc.boolean(), (hour, west) => {
      const value = `2028-02-29T00:00:00${west ? "-" : "+"}${String(hour).padStart(2, "0")}:30`;
      if (hour < 16) {
        expect(filter(value)).toEqual({ startsAt: { $eq: value } });
      } else {
        expect(() => filter(value)).toThrow("timezone offset");
      }
    }),
  );
});

it("preserves symbol keys when a neighboring date comparison expands", () => {
  const key = Symbol("raw");
  const opaque = "2028-02-29";
  const offset = vi.fn(() => 0);
  const result = normalizeDateField(
    "when",
    "datetime",
    { [key]: opaque, $gte: "2028-02-29" },
    offset,
  );
  expect(offset).toHaveBeenCalledTimes(1);
  expect(result).toStrictEqual({
    $and: [
      { when: { $gte: "2028-02-29T00:00:00.000Z" } },
      { when: { [key]: opaque } },
    ],
  });
});
