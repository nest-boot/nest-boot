import { z } from "zod";

import type { CustomFieldType } from "@/gql/graphql";

const listItems = {
  TEXT_LIST: z.string().max(4096),
  DATE_LIST: z.iso.date(),
  DATETIME_LIST: z.iso.datetime({ offset: true }),
  URL_LIST: z.httpUrl(),
  INTEGER_LIST: z.coerce.number().int(),
  DECIMAL_LIST: z.coerce.number().finite(),
};

/** Empty inputs are omitted from the create mutation. */
export function parseCustomFieldValue(type: CustomFieldType, input: string) {
  if (input === "") return undefined;
  switch (type) {
    case "BOOLEAN":
      return z.stringbool({ truthy: ["true"], falsy: ["false"] }).parse(input);
    case "INTEGER":
      return z.coerce.number().int().parse(input);
    case "DECIMAL":
      return z.coerce.number().finite().parse(input);
    case "DATE":
      return z.iso.date().parse(input);
    case "DATETIME":
      return new Date(input).toISOString();
    case "URL":
      return z.httpUrl().parse(input);
    case "TEXT":
    case "TEXTAREA":
      return input;
    case "JSON": {
      const value: unknown = JSON.parse(input);
      if (value === null) throw new Error("A null value clears the field");
      return z.json().parse(value);
    }
    case "MONEY": {
      const match = /^(-?\d+(?:\.\d+)?)\s+([A-Za-z]{3})$/.exec(input.trim());
      if (!match) throw new Error("Invalid monetary amount or currency");
      return { amount: match[1], currency: match[2].toUpperCase() };
    }
    default: {
      const lines = input.split(/\r?\n/).filter((line) => line.trim() !== "");
      return z.array(listItems[type]).min(1).max(256).parse(lines);
    }
  }
}
