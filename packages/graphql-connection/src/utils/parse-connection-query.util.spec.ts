import { REQUEST, RequestContext } from "@nest-boot/request-context";
import * as fc from "fast-check";
import { z } from "zod";

import type { ConnectionFieldOptions } from "../interfaces/index.js";
import { createFilter } from "./create-filter.util.js";
import { parseConnectionQuery } from "./parse-connection-query.util.js";

const fields = new Map<string, ConnectionFieldOptions<{ quantity: number }>>([
  ["quantity", { field: "quantity", type: "number", filterable: true }],
]);

it("distinguishes unsupported search values from failures in a configured filter transform", () => {
  const failure = new Error("Filter transform failed");
  const metadata = {
    fieldOptionsMap: fields,
    filterQuerySchema: z.unknown().transform(() => {
      throw failure;
    }),
  };
  expect(() => parseConnectionQuery("quantity:nope", metadata)).toThrow(
    expect.objectContaining({
      message: expect.stringContaining("search expression"),
      extensions: { code: "BAD_USER_INPUT" },
    }),
  );
  expect(() => parseConnectionQuery("quantity:2", metadata)).toThrow(failure);
});

const fieldOptionsMap = new Map<
  string,
  ConnectionFieldOptions<{ dueDate: string; createdAt: Date }>
>([
  [
    "due_date",
    {
      field: "due_date",
      replacement: "dueDate",
      type: "date",
      filterable: true,
    },
  ],
  [
    "created_at",
    {
      field: "created_at",
      replacement: "createdAt",
      type: "datetime",
      filterable: true,
    },
  ],
]);
const { filterQuerySchema } = createFilter("Deadlines", fieldOptionsMap);
const metadata = { fieldOptionsMap, filterQuerySchema };
const search = (query: string) => parseConnectionQuery(query, metadata);

it("omits disabled fields from global search even when marked searchable", () => {
  const fieldOptionsMap = new Map<
    string,
    ConnectionFieldOptions<{ title: string; notes: string }>
  >([
    [
      "title",
      { field: "title", type: "string", prefix: true, searchable: true },
    ],
    [
      "notes",
      { field: "notes", type: "string", searchable: true, filterable: false },
    ],
  ]);
  const text = { fieldOptionsMap, ...createFilter("Titles", fieldOptionsMap) };
  expect(parseConnectionQuery("foo*", text)).toEqual({
    title: { $like: "foo%" },
  });
});

it("falls back to the runtime timezone for invalid named zones", async () => {
  await RequestContext.run(
    () => {
      RequestContext.set(REQUEST, {
        headers: { "x-timezone": "Invalid/Zone" },
      });
      for (const empty of [undefined, null, "", "   "]) {
        expect(parseConnectionQuery(empty, metadata)).toBeNull();
      }
      expect(search("due_date:2024-01-01")).toEqual({ dueDate: "2024-01-01" });
      expect(search("created_at:2024-01-01T00:00:00Z")).toEqual({
        createdAt: "2024-01-01T00:00:00Z",
      });
      expect(search("created_at:2024-01-01")).toEqual({
        createdAt: {
          $gte: new Date(2024, 0, 1).toISOString(),
          $lt: new Date(2024, 0, 2).toISOString(),
        },
      });
    },
    { type: "http" },
  );
});

it("keeps calendar dates and explicit timestamps identical in search and filters", async () => {
  await fc.assert(
    fc.property(
      fc.date({
        min: new Date("1900-01-01"),
        max: new Date("2100-12-31"),
        noInvalidDate: true,
      }),
      (instant) => {
        const day = instant.toISOString().slice(0, 10);
        const expected = { dueDate: day };
        expect(search(`due_date:${day}`)).toEqual(expected);
        expect(filterQuerySchema.parse({ due_date: day })).toEqual(expected);
        expect(search(`due_date:>=${day}`)).toEqual({ dueDate: { $gte: day } });
        expect(
          filterQuerySchema.safeParse({ due_date: instant.toISOString() })
            .success,
        ).toBe(false);
      },
    ),
  );
  expect(search('created_at:"2027-01-15T12:00:00Z"')).toEqual({
    createdAt: "2027-01-15T12:00:00Z",
  });
  for (const invalid of ["2027-02-29", '"2027-01-15T12:00:00Z"', "-1d"]) {
    expect(() => search(`due_date:${invalid}`)).toThrow(
      expect.objectContaining({ extensions: { code: "BAD_USER_INPUT" } }),
    );
  }
});

it("applies the caller's offset only to local datetimes and calendar boundaries", async () => {
  const day = "2026-03-08";
  const check = (offset: number) =>
    RequestContext.run(
      () => {
        RequestContext.set(REQUEST, {
          headers: { "x-timezone-offset": String(offset) },
        });
        const start = Date.parse(day) + offset * 60_000;
        expect(search("due_date:" + day)).toEqual({ dueDate: day });
        expect(search("created_at:" + day)).toEqual({
          createdAt: {
            $gte: new Date(start).toISOString(),
            $lt: new Date(start + 86_400_000).toISOString(),
          },
        });
        for (const value of [
          day,
          day + "T12:00:00.123456",
          day + "T12:00:00+02:00",
        ]) {
          expect(search(`created_at:"${value}"`)).toStrictEqual(
            filterQuerySchema.parse({ created_at: value }),
          );
        }
        expect(search("created_at:2024-02")).toStrictEqual(
          filterQuerySchema.parse({
            created_at: { $between: ["2024-02-01", "2024-02-29"] },
          }),
        );
        expect(search("created_at:>2026")).toStrictEqual(
          filterQuerySchema.parse({ created_at: { $gte: "2027-01-01" } }),
        );
      },
      { type: "http" },
    );
  await fc.assert(fc.property(fc.integer({ min: -840, max: 840 }), check), {
    numRuns: 60,
    seed: 86401,
    examples: [[-840], [-480], [-345], [0], [10], [210], [840]],
  });
});

it("preserves the same relative boundary for search and structured filters", async () => {
  await fc.assert(
    fc.property(
      fc.constantFrom("d", "w", "M", "y"),
      fc.integer({ min: -50, max: 50 }),
      (unit, amount) => {
        const value = String(amount) + unit;
        for (const key of ["due_date", "created_at"]) {
          const where = search(key + ":>=" + value);
          expect(where).toStrictEqual(
            filterQuerySchema.parse({ [key]: { $gte: value } }),
          );
        }
      },
    ),
  );
});
