import type { ReturnTypeFuncValue } from "@nestjs/graphql";

import type { NativeFieldOptions } from "./native-field-options.type.js";

export type ResolvedValue<T extends ReturnTypeFuncValue> =
  NativeFieldOptions<T>["defaultValue"];
