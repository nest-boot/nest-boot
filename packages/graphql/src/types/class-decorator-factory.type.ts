import { ArgsType } from "../decorators/args-type.decorator.js";
import { InputType } from "../decorators/input-type.decorator.js";
import { InterfaceType } from "../decorators/interface-type.decorator.js";
import { ObjectType } from "../decorators/object-type.decorator.js";

export type ClassDecoratorFactory =
  | typeof ArgsType
  | typeof ObjectType
  | typeof InterfaceType
  | typeof InputType;
