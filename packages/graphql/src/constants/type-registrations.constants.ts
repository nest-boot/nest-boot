import type { Type } from "@nestjs/common";
import { TypeMetadataStorage as storage } from "@nestjs/graphql/dist/schema-builder/storages/type-metadata.storage.js";

export const typeRegistrations = {
  ObjectType: (type: Type) => storage.getObjectTypeMetadataByTarget(type),
  InputType: (type: Type) => storage.getInputTypeMetadataByTarget(type),
  InterfaceType: (type: Type) => storage.getInterfaceMetadataByTarget(type),
  ArgsType: (type: Type) => storage.getArgumentsMetadataByTarget(type),
};

// The native compiler reads only the fields declared on each target.
export const compileDeclarations = storage.compileClassMetadata.bind(storage);
