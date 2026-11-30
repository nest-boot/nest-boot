import { customFieldValueSchemas } from "@nest-boot/custom-field/value-schemas";
import { z } from "zod";

import type { CustomFieldType } from "@/gql/graphql";

/** Empty inputs are omitted from the create mutation. */
export function parseCustomFieldValue(type: CustomFieldType, input: string) {
  if (input === "") return undefined;
  const value = formValue(type, input);
  const name = type.toLowerCase() as Lowercase<CustomFieldType>;
  return customFieldValueSchemas[name].parse(value);
}

function formValue(type: CustomFieldType, input: string) {
  switch (type) {
    case "BOOLEAN":
      return z.stringbool({ truthy: ["true"], falsy: ["false"] }).parse(input);
    case "INTEGER":
    case "DECIMAL":
      return Number(input);
    case "DATE":
      return input;
    case "DATETIME":
      return new Date(input).toISOString();
    case "URL":
    case "TEXT":
    case "TEXTAREA":
      return input;
    case "JSON": {
      const value: unknown = JSON.parse(input);
      if (value === null) throw new Error("A null value clears the field");
      return value;
    }
    case "MONEY": {
      const match = /^(-?\d+(?:\.\d+)?)\s+([A-Za-z]{3})$/.exec(input.trim());
      if (!match) throw new Error("Invalid monetary amount or currency");
      return { amount: match[1], currency: match[2].toUpperCase() };
    }
    default: {
      const lines = input.split(/\r?\n/).filter((line) => line.trim() !== "");
      if (!lines.length) throw new Error("Empty list");
      return type === "INTEGER_LIST" || type === "DECIMAL_LIST"
        ? lines.map(Number)
        : lines;
    }
  }
}
