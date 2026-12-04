import "reflect-metadata";

/**
 * Preserves the original method name and all Reflect metadata keys on a wrapped function.
 * @param source - Original method function.
 * @param target - Newly created wrapper function.
 */
export function copyMethodMetadata(
  source: (...args: never[]) => unknown,
  target: (...args: never[]) => unknown,
): void {
  Object.defineProperty(target, "name", {
    value: source.name,
    configurable: true,
  });

  for (const key of Reflect.getMetadataKeys(source)) {
    Reflect.defineMetadata(key, Reflect.getMetadata(key, source), target);
  }
}
