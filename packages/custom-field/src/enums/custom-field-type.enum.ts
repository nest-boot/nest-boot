import { registerEnumType } from "@nest-boot/graphql";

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
registerEnumType(CustomFieldType, { name: "CustomFieldType" });
