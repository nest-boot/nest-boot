import type { Type } from "@nestjs/common";
import { TypeMetadataStorage as storage } from "@nestjs/graphql";

/** Nest stores a separate registration for each category on a class. */
export const typeRegistrations = {
  ObjectType: (type: Type) => storage.getObjectTypeMetadataByTarget(type),
  InputType: (type: Type) => storage.getInputTypeMetadataByTarget(type),
  InterfaceType: (type: Type) => storage.getInterfaceMetadataByTarget(type),
  ArgsType: (type: Type) => storage.getArgumentsMetadataByTarget(type),
};
