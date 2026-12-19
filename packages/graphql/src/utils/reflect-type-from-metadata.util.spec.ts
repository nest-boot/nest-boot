import "reflect-metadata";

import { UndefinedTypeError } from "../schema-builder/errors/undefined-type.error.js";
import { reflectTypeFromMetadata } from "./reflect-type-from-metadata.util.js";

it("requires an explicit item type for a reflected array", () => {
  class Book {
    authors!: string[];
  }
  const field = {
    metadataKey: "design:type",
    prototype: Book.prototype,
    propertyKey: "authors",
  } as const;
  Reflect.defineMetadata(
    field.metadataKey,
    Array,
    field.prototype,
    field.propertyKey,
  );
  expect(() => reflectTypeFromMetadata(field)).toThrow(UndefinedTypeError);
  const list = reflectTypeFromMetadata({
    ...field,
    explicitTypeFn: () => [String],
  });
  expect(list.typeFn()).toBe(String);
  expect(list.options).toMatchObject({ isArray: true, arrayDepth: 1 });
});
