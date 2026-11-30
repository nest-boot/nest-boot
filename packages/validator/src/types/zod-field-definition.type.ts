import type { ZodFieldSchema } from "./zod-field-schema.type.js";
import type { ZodFieldSchemaFactory } from "./zod-field-schema-factory.type.js";

/** A schema or lazy schema factory accepted by {@link ZodField}. */
export type ZodFieldDefinition = ZodFieldSchema | ZodFieldSchemaFactory;
