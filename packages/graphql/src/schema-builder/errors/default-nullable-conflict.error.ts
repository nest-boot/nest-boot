import type { NullableList } from "../../types/nullable-list.type.js";

export class DefaultNullableConflictError extends Error {
  constructor(
    hostTypeName: string,
    defaultVal: any,
    isNullable: boolean | NullableList,
  ) {
    super(
      `Incorrect "nullable" option value set for ${hostTypeName}. Do not combine "defaultValue: ${String(defaultVal)}" with "nullable: ${String(isNullable)}".`,
    );
  }
}
