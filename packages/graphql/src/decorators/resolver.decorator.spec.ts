import { RESOLVER_TYPE_METADATA } from "../graphql.constants.js";
import { InterfaceType } from "./interface-type.decorator.js";
import { ObjectType } from "./object-type.decorator.js";
import { Resolver } from "./resolver.decorator.js";

it.each([
  { name: "ObjectType", decorate: ObjectType },
  { name: "InterfaceType", decorate: InterfaceType },
])("evaluates the $name reference once during decoration", ({ decorate }) => {
  @decorate("CatalogEntry")
  class Entry {}

  let calls = 0;
  @Resolver(() => {
    calls++;
    return Entry;
  })
  class EntryResolver {}

  expect(Reflect.getMetadata(RESOLVER_TYPE_METADATA, EntryResolver)).toBe(
    "CatalogEntry",
  );
  expect(calls).toBe(1);
});
