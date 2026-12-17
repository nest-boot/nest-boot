import type { ReturnTypeFuncValue } from "#engine/graphql/index.js";

import type { NativeFieldOptions } from "./native-field-options.type.js";

export type ResolvedValue<T extends ReturnTypeFuncValue> =
  NativeFieldOptions<T>["defaultValue"];
