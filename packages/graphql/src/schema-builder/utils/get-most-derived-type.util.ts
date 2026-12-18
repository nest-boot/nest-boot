import type { Abstract } from "@nestjs/common";
/**
 * Returns the most derived of the given classes that the value is an instance
 * of, so that an instance of a subclass is not resolved as its parent class.
 * @param instance Instance supplying the implementation.
 * @param types Registered types.
 * @returns Most specific matching class, if any.
 */
export function getMostDerivedType<T extends Abstract<object>>(
  instance: unknown,
  types: readonly T[],
): T | undefined {
  return types
    .filter((type) => instance instanceof type)
    .reduce<
      T | undefined
    >((mostDerived, type) => (!mostDerived || type.prototype instanceof mostDerived ? type : mostDerived), undefined);
}
