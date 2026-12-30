import { raw } from "@mikro-orm/core";
import { REQUEST, RequestContext } from "@nest-boot/request-context";
import * as fc from "fast-check";
import { parseConstValue } from "graphql";

import type { ConnectionFieldOptions } from "../interfaces/index.js";
import { combine } from "./combine.util.js";
import { createFilter } from "./create-filter.util.js";
import { normalizeDateFilter } from "./normalize-date-filter.util.js";

interface RecordWithDates {
  dueDate: string;
  createdAt: Date;
  updatedAt: Date;
  owner: { birthday: Date };
  name: string;
  count: number;
}

const fields = new Map<string, ConnectionFieldOptions<RecordWithDates>>([
  [
    "created_at",
    { field: "created_at", type: "datetime", replacement: "createdAt" },
  ],
  ["due_date", { field: "due_date", type: "date", replacement: "dueDate" }],
  ["updatedAt", { field: "updatedAt", type: "datetime" }],
  [
    "birthday",
    { field: "birthday", type: "datetime", replacement: "owner.birthday" },
  ],
  ["name", { field: "name", type: "string" }],
  ["count", { field: "count", type: "number" }],
]);
const { Filter, filterQuerySchema } = createFilter("RecordDates", fields);

/**
 * Returns callback result within a request with the supplied timezone header.
 * @param timezoneOffset - Client timezone offset in minutes.
 * @param action - Permission action to check.
 * @returns Callback result within a request with the supplied timezone header.
 */
function withTimezoneOffset<T>(
  timezoneOffset: string | string[] | undefined,
  action: () => T,
): Promise<T> {
  return RequestContext.run(
    () => {
      RequestContext.set(REQUEST, {
        headers: { "x-timezone-offset": timezoneOffset },
      });
      return action();
    },
    { type: "http" },
  );
}

describe("connection date-only filters", () => {
  it("reads the request timezone for GraphQL variables and literals and respects aliases", async () => {
    const input = {
      created_at: "2026-09-24",
      due_date: "2026-09-24",
      updatedAt: { $eq: "2026-09-24" },
    };
    const expectedRange = {
      $gte: "2026-09-23T16:00:00.000Z",
      $lt: "2026-09-24T16:00:00.000Z",
    };
    await withTimezoneOffset("-480", () => {
      expect(Filter.coerceInputValue(input)).toEqual({
        createdAt: expectedRange,
        dueDate: "2026-09-24",
        updatedAt: expectedRange,
      });
      expect(Filter.coerceInputValue(JSON.stringify(input))).toEqual({
        createdAt: expectedRange,
        dueDate: "2026-09-24",
        updatedAt: expectedRange,
      });
      expect(
        Filter.coerceInputLiteral?.(
          parseConstValue('{birthday: "2026-09-24"}'),
        ),
      ).toEqual({ owner: { birthday: expectedRange } });
    });
  });

  it.each([
    ["-480", "2026-03-08T16:00:00.000Z"],
    ["240", "2026-03-09T04:00:00.000Z"],
    ["-345", "2026-03-08T18:15:00.000Z"],
  ])(
    "uses the supplied fixed offset %s for calendar boundaries",
    async (offset, next) => {
      await withTimezoneOffset(offset, () => {
        expect(
          Filter.coerceInputValue({ updatedAt: { $lte: "2026-03-08" } }),
        ).toEqual({ updatedAt: { $lt: next } });
      });
    },
  );

  it.each([
    ["2024-02-29", "2024-03-01"],
    ["2100-02-28", "2100-03-01"],
    ["2026-04-30", "2026-05-01"],
    ["2026-12-31", "2027-01-01"],
    ["0099-12-31", "0100-01-01"],
  ])(
    "preserves calendar boundaries and the year for %s",
    async (date, next) => {
      await withTimezoneOffset("0", () => {
        expect(Filter.coerceInputValue({ updatedAt: date })).toEqual({
          updatedAt: {
            $gte: `${date}T00:00:00.000Z`,
            $lt: `${next}T00:00:00.000Z`,
          },
        });
      });
    },
  );

  it.each([
    ["-840", "2025-12-31T10:00:00.000Z", "2026-01-01T10:00:00.000Z"],
    ["840", "2026-01-01T14:00:00.000Z", "2026-01-02T14:00:00.000Z"],
    ["1", "2026-01-01T00:01:00.000Z", "2026-01-02T00:01:00.000Z"],
    ["-1", "2025-12-31T23:59:00.000Z", "2026-01-01T23:59:00.000Z"],
  ])(
    "keeps minute offsets exact across year boundaries: %s",
    async (offset, start, next) => {
      await withTimezoneOffset(offset, () => {
        expect(Filter.coerceInputValue({ updatedAt: "2026-01-01" })).toEqual({
          updatedAt: { $gte: start, $lt: next },
        });
      });
    },
  );

  it.each([
    ["$gte", "$gte", "2026-09-23T16:00:00.000Z"],
    ["$gt", "$gte", "2026-09-24T16:00:00.000Z"],
    ["$lt", "$lt", "2026-09-23T16:00:00.000Z"],
    ["$lte", "$lt", "2026-09-24T16:00:00.000Z"],
  ])(
    "expands %s using the user's calendar day",
    async (operator, normalized, bound) => {
      await withTimezoneOffset("-480", () => {
        expect(
          filterQuerySchema.parse({ updatedAt: { [operator]: "2026-09-24" } }),
        ).toEqual({ updatedAt: { [normalized]: bound } });
      });
    },
  );

  it("expands range end dates without overwriting compound constraints", async () => {
    await withTimezoneOffset("-480", () => {
      expect(
        Filter.coerceInputValue({
          created_at: { $between: ["2026-09-01", "2026-09-24"] },
        }),
      ).toEqual({
        $and: [
          { createdAt: { $gte: "2026-08-31T16:00:00.000Z" } },
          { createdAt: { $lt: "2026-09-24T16:00:00.000Z" } },
        ],
      });
      expect(
        Filter.coerceInputValue({
          updatedAt: { $gt: "2026-09-24", $gte: "2026-09-01" },
        }),
      ).toEqual({
        $and: [
          { updatedAt: { $gte: "2026-09-24T16:00:00.000Z" } },
          { updatedAt: { $gte: "2026-08-31T16:00:00.000Z" } },
        ],
      });
    });
  });

  it("retains timestamp precision and leaves non-date fields and nulls unchanged", () => {
    const timestamp = "2026-09-24T14:30:00+08:00";
    expect(
      Filter.coerceInputValue({
        updatedAt: { $lte: timestamp },
        name: { $in: ["2026-09-24", "-1d"] },
        count: { $between: [1, 2] },
        created_at: { $eq: null },
      }),
    ).toEqual({
      updatedAt: { $lte: timestamp },
      name: { $in: ["2026-09-24", "-1d"] },
      count: { $gte: 1, $lte: 2 },
      createdAt: { $eq: null },
    });
    expect(
      Filter.coerceInputValue({
        updatedAt: { $between: [timestamp, timestamp] },
      }),
    ).toEqual({ updatedAt: { $gte: timestamp, $lte: timestamp } });
  });

  it("expands exclusions and lists inside logical filters", async () => {
    await withTimezoneOffset("0", () => {
      const range = {
        $gte: "2026-09-24T00:00:00.000Z",
        $lt: "2026-09-25T00:00:00.000Z",
      };
      expect(
        Filter.coerceInputValue({
          $or: [{ updatedAt: { $ne: "2026-09-24" } }, { name: "example" }],
        }),
      ).toEqual({ $or: [{ $not: { updatedAt: range } }, { name: "example" }] });
      expect(
        Filter.coerceInputValue({ updatedAt: { $in: ["2026-09-24", null] } }),
      ).toEqual({ $or: [{ updatedAt: range }, { updatedAt: { $eq: null } }] });
      expect(
        Filter.coerceInputValue({
          $not: { birthday: { $nin: ["2026-09-24"] } },
        }),
      ).toEqual({ $not: { owner: { $not: { $or: [{ birthday: range }] } } } });
    });
  });

  it("uses the runtime timezone by default and isolates concurrent request contexts", async () => {
    const parse = () => Filter.coerceInputValue({ updatedAt: "2026-09-24" });
    expect(parse()).toEqual({
      updatedAt: {
        $gte: new Date(2026, 8, 24).toISOString(),
        $lt: new Date(2026, 8, 25).toISOString(),
      },
    });
    const [shanghai, newYork] = await Promise.all([
      withTimezoneOffset("-480", async () => {
        await Promise.resolve();
        return parse();
      }),
      withTimezoneOffset("240", async () => {
        await Promise.resolve();
        return parse();
      }),
    ]);
    expect(shanghai).toEqual({
      updatedAt: {
        $gte: "2026-09-23T16:00:00.000Z",
        $lt: "2026-09-24T16:00:00.000Z",
      },
    });
    expect(newYork).toEqual({
      updatedAt: {
        $gte: "2026-09-24T04:00:00.000Z",
        $lt: "2026-09-25T04:00:00.000Z",
      },
    });
  });

  it("rejects invalid dates and operators before normalization", () => {
    for (const value of [
      "2026-02-30",
      "2100-02-29",
      "2026-13-01",
      "2026-00-01",
      "2026/09/24",
      "2026-09-24extra",
      { $between: ["2026-09-01"] },
      { $between: ["2026-09-01", "2026-09-24"], $gte: "2026-09-01" },
      { $unknown: "2026-09-24" },
    ]) {
      expect(() => Filter.coerceInputValue({ updatedAt: value })).toThrow();
    }
  });

  it.each([
    "Asia/Shanghai",
    "",
    "841",
    "-841",
    "1.5",
    "Infinity",
    ["0", "-480"],
  ])("ignores invalid legacy timezone headers: %j", async (timezoneOffset) => {
    const parse = () => Filter.coerceInputValue({ updatedAt: "2026-09-24" });
    expect(await withTimezoneOffset(timezoneOffset, parse)).toEqual(parse());
  });

  it("converts fixed offsets beyond the PostgreSQL displacement limit to UTC", async () => {
    await RequestContext.run(
      () => {
        RequestContext.setTimezone("+16:00");
        expect(
          filterQuerySchema.parse({ updatedAt: "2026-03-08T16:30:00" }),
        ).toEqual({
          updatedAt: "2026-03-08T00:30:00Z",
        });
      },
      { type: "queue" },
    );
  });

  it("interprets wall times using the selected date while preserving microseconds", async () => {
    await RequestContext.run(
      () => {
        RequestContext.setTimezone("America/New_York");
        expect(
          filterQuerySchema.parse({
            updatedAt: "2026-01-01T07:30:00.123456",
            created_at: "2026-07-01T07:30:00.123456",
          }),
        ).toEqual({
          updatedAt: "2026-01-01T12:30:00.123456Z",
          createdAt: "2026-07-01T11:30:00.123456Z",
        });
      },
      { type: "queue" },
    );
  });

  it.each([
    ["2026-03-08", "2026-03-08T05:00:00.000Z", "2026-03-09T04:00:00.000Z"],
    ["2026-11-01", "2026-11-01T04:00:00.000Z", "2026-11-02T05:00:00.000Z"],
  ])(
    "uses separate midnight offsets across DST on %s",
    async (day, start, end) => {
      await RequestContext.run(
        () => {
          RequestContext.setTimezone("America/New_York");
          expect(Filter.coerceInputValue({ updatedAt: day })).toEqual({
            updatedAt: { $gte: start, $lt: end },
          });
        },
        { type: "queue" },
      );
    },
  );
});

it("skips timezone handling when no datetime field can expand", async () => {
  const { Filter } = createFilter<RecordWithDates>(
    "CalendarOnly",
    new Map([
      ["due_date", { field: "due_date", type: "date", replacement: "dueDate" }],
    ]),
  );
  await withTimezoneOffset("unused", () => {
    expect(Filter.coerceInputValue({ due_date: "2028-02-29" })).toEqual({
      dueDate: "2028-02-29",
    });
  });
});

it("retains raw values by identity, including in callback predicates", () => {
  const fragment = raw("lower(?)", ["Example"]);
  const { filterQuerySchema } = createFilter<RecordWithDates>(
    "WithExpression",
    new Map([
      ...fields,
      [
        "computed",
        {
          field: "computed",
          type: "boolean",
          replacement: () => ({ name: { $eq: fragment } }),
        },
      ],
    ]),
  );
  const result = filterQuerySchema.parse({ computed: true });
  expect(result).toHaveProperty("name.$eq", fragment);
  expect(Reflect.get(result.name as object, "$eq")).toBe(fragment);
});

it("preserves raw keys at every logical depth while expanding adjacent timestamps", async () => {
  const key = raw((alias) => `lower(${alias}.name)`);
  const wrap = (clause: object, operator: string) =>
    operator === "$not" ? { $not: clause } : { [operator]: [clause] };
  await fc.assert(
    fc.property(
      fc.array(fc.constantFrom("$and", "$or", "$not"), { maxLength: 5 }),
      fc.string(),
      fc.boolean(),
      fc.integer({ min: -840, max: 840 }),
      (operators, text, nested, offset) => {
        const root = (clause: object) => (nested ? { owner: clause } : clause);
        const predicate = { [key]: text };
        const input = operators.reduce<object>(wrap, {
          ...predicate,
          createdAt: "2028-02-29",
        });
        const start = Date.UTC(2028, 1, 29) + offset * 60_000;
        const expected = operators.reduce<object>(wrap, {
          ...predicate,
          createdAt: {
            $gte: new Date(start).toISOString(),
            $lt: new Date(start + 86_400_000).toISOString(),
          },
        });
        expect(
          normalizeDateFilter(
            root(input),
            new Map([
              ["createdAt", "datetime"],
              ["owner.createdAt", "datetime"],
            ] as const),
            offset,
          ),
        ).toStrictEqual(root(expected));
      },
    ),
  );
});

it("retains symbol operands next to date operators and repeated raw keys", () => {
  const key = raw("lower(name)");
  // A date-shaped SQL operand is text here, even if it is not a real date.
  const left = { [key]: "2027-02-29" };
  const right = { [key]: "other" };
  expect(combine([left, right])).toEqual({ $and: [left, right] });
  expect(
    normalizeDateFilter(
      { createdAt: { $gte: "2028-02-29", ...left } },
      new Map([["createdAt", "datetime"]] as const),
      0,
    ),
  ).toStrictEqual({
    $and: [
      { createdAt: { $gte: "2028-02-29T00:00:00.000Z" } },
      { createdAt: left },
    ],
  });
});

it("expands callback date lists and mixed bounds without rewriting raw operands", () => {
  const instant = raw("now()");
  const fields = new Map([["createdAt", "datetime"]] as const);
  const day = "2028-02-29";
  const start = "2028-02-29T00:00:00.000Z";
  expect(normalizeDateFilter({ createdAt: null }, fields, 0)).toEqual({
    createdAt: null,
  });
  expect(normalizeDateFilter({ createdAt: [day, null] }, fields, 0)).toEqual({
    $or: [
      { createdAt: { $gte: start, $lt: "2028-03-01T00:00:00.000Z" } },
      { createdAt: { $eq: null } },
    ],
  });
  expect(
    normalizeDateFilter({ createdAt: { $gte: day, $lt: instant } }, fields, 0),
  ).toStrictEqual({
    $and: [{ createdAt: { $gte: start } }, { createdAt: { $lt: instant } }],
  });
});

it("applies the caller's offset to local timestamps in scalar, range and list filters", async () => {
  await fc.assert(
    fc.property(
      fc.integer({ min: -840, max: 840 }),
      fc.date({
        min: new Date("2000-01-01"),
        max: new Date("2099-12-31"),
        noInvalidDate: true,
      }),
      async (offset, date) => {
        const local = date.toISOString().slice(0, -1);
        const utc = date.getTime() + offset * 60_000;
        const instant = (value: unknown) => Date.parse(String(value));
        await withTimezoneOffset(String(offset), () => {
          const filter = filterQuerySchema.parse({
            created_at: local,
            updatedAt: { $gte: local, $lt: date.toISOString() },
            birthday: { $in: [local, date.toISOString()] },
          });
          expect(instant(filter.createdAt)).toBe(utc);
          const range = filter.updatedAt as { $gte: string; $lt: string };
          expect(instant(range.$gte)).toBe(utc);
          expect(range.$lt).toBe(date.toISOString());
          const owner = filter.owner as { birthday: { $in: string[] } };
          expect(owner.birthday.$in.map(instant)).toEqual([
            utc,
            date.getTime(),
          ]);
        });
      },
    ),
  );
});

it("keeps local precision and explicit zones in a mixed datetime list", () => {
  const local = "2026-03-08T12:34:56.123456";
  const utc = local + "Z";
  const other = local + "-04:00";
  const fields = new Map([["createdAt", "datetime"]] as const);
  expect(
    normalizeDateFilter({ createdAt: [local, utc, other] }, fields, 0),
  ).toEqual({
    createdAt: { $in: [local + "+00:00", utc, other] },
  });
  expect(
    normalizeDateFilter(
      { createdAt: { $nin: [local, utc, other] } },
      fields,
      -345,
    ),
  ).toEqual({
    createdAt: { $nin: [local + "+05:45", utc, other] },
  });
});

it.each([
  { $like: "%2026-03-08T12:34:56" },
  { $like: "2026-03-08" },
  { $contains: ["2026-03-08"] },
])(
  "preserves callback operators without date comparison semantics: %j",
  (condition) => {
    const predicate = { createdAt: condition };
    expect(
      normalizeDateFilter(
        predicate,
        new Map([["createdAt", "datetime"]] as const),
        60,
      ),
    ).toEqual(predicate);
  },
);

it("keeps calendar lists returned by callbacks independent of timestamp rules", async () => {
  const dates = ["2028-02-29", "2028-03-01"];
  const { filterQuerySchema } = createFilter<RecordWithDates>(
    "CalendarList",
    new Map([
      ...fields,
      [
        "upcoming",
        {
          field: "upcoming",
          type: "boolean",
          replacement: () => ({ dueDate: dates }),
        },
      ],
    ]),
  );
  await withTimezoneOffset("unused", () => {
    expect(filterQuerySchema.parse({ upcoming: true })).toEqual({
      dueDate: { $in: dates },
    });
  });
  const predicate = { dueDate: { $lt: "2028-03-01T00:00:00" } };
  expect(
    normalizeDateFilter(predicate, new Map([["dueDate", "date"]]), 60),
  ).toEqual(predicate);
});
