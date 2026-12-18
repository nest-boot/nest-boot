import type { EnumDefinition } from "../interfaces/enum-definition.interface.js";
import type { InterfaceTypeDefinition } from "../interfaces/interface-type-definition.interface.js";
import type { ObjectTypeDefinition } from "../interfaces/object-type-definition.interface.js";
import type { UnionDefinition } from "../interfaces/union-definition.interface.js";

export type GqlOutputType =
  | InterfaceTypeDefinition
  | ObjectTypeDefinition
  | EnumDefinition
  | UnionDefinition;
