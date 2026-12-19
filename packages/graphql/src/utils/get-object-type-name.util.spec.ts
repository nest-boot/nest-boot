import { getObjectTypeName, InterfaceType, ObjectType } from "../index.js";

it("reads the declared object name before a schema is built", () => {
  @ObjectType("CatalogEntry")
  abstract class Entry {}

  @ObjectType()
  class Book extends Entry {}

  expect(getObjectTypeName(Entry)).toBe("CatalogEntry");
  expect(getObjectTypeName(Book)).toBe("Book");
});

it("only reads an object declaration on the class itself", () => {
  @ObjectType({ isAbstract: true })
  class Connection {}

  class MissingType extends Connection {}

  @InterfaceType()
  abstract class Node {}

  expect(getObjectTypeName(MissingType)).toBeUndefined();
  expect(getObjectTypeName(Node)).toBeUndefined();
});
