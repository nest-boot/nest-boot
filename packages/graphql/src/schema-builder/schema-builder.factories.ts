import { ArgsFactory } from "./factories/args.factory.js";
import { AstDefinitionNodeFactory } from "./factories/ast-definition-node.factory.js";
import { EnumDefinitionFactory } from "./factories/enum-definition.factory.js";
import { InputTypeFactory } from "./factories/input-type.factory.js";
import { InputTypeDefinitionFactory } from "./factories/input-type-definition.factory.js";
import { InterfaceDefinitionFactory } from "./factories/interface-definition.factory.js";
import { ObjectTypeDefinitionFactory } from "./factories/object-type-definition.factory.js";
import { OutputFieldsFactory } from "./factories/output-fields.factory.js";
import { OutputTypeFactory } from "./factories/output-type.factory.js";
import { ResolveTypeFactory } from "./factories/resolve-type.factory.js";
import { RootTypeFactory } from "./factories/root-type.factory.js";
import { UnionDefinitionFactory } from "./factories/union-definition.factory.js";

export const schemaBuilderFactories = [
  EnumDefinitionFactory,
  InputTypeDefinitionFactory,
  ArgsFactory,
  InputTypeFactory,
  InterfaceDefinitionFactory,
  ObjectTypeDefinitionFactory,
  OutputFieldsFactory,
  OutputTypeFactory,
  ResolveTypeFactory,
  RootTypeFactory,
  UnionDefinitionFactory,
  AstDefinitionNodeFactory,
];
