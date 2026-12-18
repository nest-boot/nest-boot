import type { NullableList } from "../../types/nullable-list.type.js";

export class InvalidNullableOptionError extends Error {
  constructor(name: string, nullable?: boolean | NullableList) {
    super(
      `Incorrect nullable option set for ${name}. Do not combine non-list type with nullable "${String(nullable)}".`,
    );
  }
}
