import { customFieldValueSchemas } from "@nest-boot/custom-field/value-schemas";

import type { CustomFieldType } from "@/gql/graphql";

/** Prepare the mutation string and its typed value for form validation. */
export function parseCustomFieldValue(
  type: CustomFieldType,
  input: string | Array<string>,
) {
  if (!input.length) return undefined;
  const text = Array.isArray(input)
    ? JSON.stringify(input)
    : formText(type, input);
  return { text, value: customFieldValueSchemas[type].parse(text) };
}

function formText(type: CustomFieldType, input: string) {
  if (type === "DATETIME") return new Date(input).toISOString();
  if (type === "MONEY") {
    const match = /^(-?\d+(?:\.\d+)?)\s+([A-Za-z]{3})$/.exec(input.trim());
    if (!match) throw new Error("Invalid monetary amount or currency");
    return JSON.stringify({
      amount: match[1],
      currency: match[2].toUpperCase(),
    });
  }
  if (type.endsWith("_LIST")) {
    const lines = input.split(/\r?\n/).filter((line) => line.trim() !== "");
    if (!lines.length) throw new Error("Empty list");
    if (type === "INTEGER_LIST" || type === "DECIMAL_LIST") {
      const item =
        type === "INTEGER_LIST"
          ? customFieldValueSchemas.INTEGER
          : customFieldValueSchemas.DECIMAL;
      return JSON.stringify(lines.map((line) => item.parse(line.trim())));
    }
    return JSON.stringify(lines);
  }
  return input;
}
