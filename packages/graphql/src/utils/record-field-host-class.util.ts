import { fieldHostClasses } from "../constants/type.constants.js";
import type { AbstractClassConstructor } from "../types/abstract-class-constructor.type.js";

/**
 * Records a class constructor that has at least one `@Field()` decorator so
 * `@ObjectType()`, `@InputType()`, `@InterfaceType()`, and `@ArgsType()` can
 * bridge inheritance through unannotated intermediate mixins.
 * @param target - Class constructor decorated with `@Field()`.
 */
export function recordFieldHostClass(target: AbstractClassConstructor): void {
  fieldHostClasses.add(target);
}
