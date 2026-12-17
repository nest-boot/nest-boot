import type { GraphQLEnumOptions } from "@nest-boot/graphql";

export enum CustomFieldType {
  TEXT = "text",
  TEXT_LIST = "text_list",
  TEXTAREA = "textarea",
  INTEGER = "integer",
  INTEGER_LIST = "integer_list",
  DECIMAL = "decimal",
  DECIMAL_LIST = "decimal_list",
  BOOLEAN = "boolean",
  DATE = "date",
  DATE_LIST = "date_list",
  DATETIME = "datetime",
  DATETIME_LIST = "datetime_list",
  URL = "url",
  URL_LIST = "url_list",
  MONEY = "money",
  JSON = "json",
}
/** GraphQL documentation for CustomFieldType. */
export const customFieldTypeEnum = {
  type: CustomFieldType,
  name: "CustomFieldType",
  description:
    "Data type and validation shape of a workspace custom field definition.",
  valuesMap: {
    TEXT: { description: "Single-line plain text value." },
    TEXT_LIST: {
      description: "Ordered list of single-line plain text values.",
    },
    TEXTAREA: { description: "Multi-line text value." },
    INTEGER: { description: "64-bit safe whole-number integer value." },
    INTEGER_LIST: {
      description: "Ordered list of whole-number integer values.",
    },
    DECIMAL: { description: "Decimal numeric value." },
    DECIMAL_LIST: { description: "Ordered list of decimal numeric values." },
    BOOLEAN: { description: "True or false boolean flag." },
    DATE: { description: "Calendar date string in ISO `YYYY-MM-DD` format." },
    DATE_LIST: {
      description:
        "Ordered list of calendar date strings in ISO `YYYY-MM-DD` format.",
    },
    DATETIME: { description: "ISO-8601 UTC date-time timestamp." },
    DATETIME_LIST: {
      description: "Ordered list of ISO-8601 UTC date-time timestamps.",
    },
    URL: { description: "Validated HTTP or HTTPS URL string." },
    URL_LIST: {
      description: "Ordered list of validated HTTP or HTTPS URL strings.",
    },
    MONEY: {
      description:
        "Structured monetary amount with a currency code and numeric amount.",
    },
    JSON: { description: "Arbitrary valid JSON value." },
  },
} satisfies GraphQLEnumOptions;
