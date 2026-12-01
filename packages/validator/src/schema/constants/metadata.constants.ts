import type { ZodClass } from "../../interfaces/zod-class.interface.js";
import type { ZodObjectOptions } from "../../interfaces/zod-object-options.interface.js";
import type { ZodFieldDefinition } from "../../types/zod-field-definition.type.js";

export const fieldsByPrototype = new WeakMap<
  object,
  Map<string, ZodFieldDefinition>
>();

export const optionsByClass = new WeakMap<
  ZodClass,
  Readonly<ZodObjectOptions>
>();

export const metadataRevision = { version: 0 };
